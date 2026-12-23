import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Eye, Minus, Plus, RotateCcw, Users, X, Zap } from 'lucide-react'

import type {
  PredictionResult,
  SampleTeam,
  Side,
  SiteFilter,
  UtilityKind,
  Vec2,
} from '../../types/tactics.ts'
import { computePlanarSightline, prepareWalls } from '../../engine/raycast.ts'
import type { SightlineResult } from '../../engine/raycast.ts'
import { computeReactionDistribution } from '../../engine/reactionModel.ts'
import { solveAutoCounter } from '../../engine/autoCounter.ts'
import type { AutoCounterResult } from '../../engine/autoCounter.ts'
import { MAP_CALLOUTS, SCHEMATIC_WALLS } from '../../data/sampleData.ts'
import { UTILITY_RADIUS, useSandboxState } from '../../hooks/useSandboxState.ts'
import { useRoundTimeline } from '../../hooks/useRoundTimeline.ts'
import { ENEMY_OP_ID } from '../../data/roster.ts'
import { RoundScrubber } from './RoundScrubber.tsx'
import { ScoreChip } from './ScoreChip.tsx'
import { useViewport } from '../../hooks/useViewport.ts'
import { MapCanvas } from './MapCanvas.tsx'
import { toSmokeCircles } from '../../data/utilityAdapter.ts'
import { LeftPanel } from './LeftPanel.tsx'
import { RightPanel } from './RightPanel.tsx'
import type { RightTab } from './RightPanel.tsx'
import { LiveSimTab } from './LiveSimTab.tsx'
import { OpProfilerTab } from './OpProfilerTab.tsx'
import { ExportModal } from '../modals/ExportModal.tsx'
import { AutoCounterPill } from './AutoCounterPill.tsx'
import { MAP_SIZE } from '../../data/sampleData.ts'

interface SandboxViewProps {
  readonly team: SampleTeam
  readonly side: Side
  readonly site: SiteFilter
  readonly exportOpen: boolean
  readonly onCloseExport: () => void
  readonly onToast: (message: string, tone?: 'ok' | 'error') => void
  readonly onPinnedSampleCount: (n: number) => void
}

const PREPARED_WALLS = prepareWalls(SCHEMATIC_WALLS)

/** Derive an actionable counter tip. Stated as derived, never as a fact. */
function counterTipFor(blockedPct: number, top: PredictionResult | undefined): string {
  if (top === undefined || top.insufficientData) {
    return (
      'Not enough matching rounds to recommend a counter. Treat this angle as ' +
      'unknown and clear it manually.'
    )
  }
  if (blockedPct < 15) {
    return 'This angle is still effectively open — add or reposition a smoke before entry.'
  }
  if (top.reaction === 'repeek') {
    return 'Expect a re-peek through the smoke. Hold a crossfire on the smoke edge and trade instantly.'
  }
  if (top.reaction === 'retreat') {
    return 'They tend to give up the angle. Take the space immediately and set up for the retake.'
  }
  return 'Expect a rotation off this angle. Watch the flank and cover the rotate path.'
}

export function SandboxView(props: SandboxViewProps) {
  const sandbox = useSandboxState()
  const view = useViewport(MAP_SIZE)
  const svgRef = useRef<SVGSVGElement | null>(null)

  const [armed, setArmed] = useState<UtilityKind | null>(null)
  const [compare, setCompare] = useState(false)
  const [tab, setTab] = useState<RightTab>('live-sim')
  const [playerId, setPlayerId] = useState(props.team.players[0]!.id)
  const [spotsShown, setSpotsShown] = useState(false)
  const [autoResult, setAutoResult] = useState<AutoCounterResult | null>(null)
  const [recentIds, setRecentIds] = useState<readonly string[]>([])
  const [promptDismissed, setPromptDismissed] = useState(false)
  const [solving, setSolving] = useState(false)
  const [dimOthers, setDimOthers] = useState(true)
  const timeline = useRoundTimeline()

  // Escape cancels an armed utility.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setArmed(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Site filter pans/zooms the canvas to the chosen zone.
  useEffect(() => {
    if (props.site === 'all') {
      view.reset()
      return
    }
    const zone = MAP_CALLOUTS.filter((c) => c.site === props.site)
    if (zone.length === 0) return
    const centre: Vec2 = {
      x: zone.reduce((sum, c) => sum + c.position.x, 0) / zone.length,
      y: zone.reduce((sum, c) => sum + c.position.y, 0) / zone.length,
    }
    view.focusOn(centre, 1.75)
    // view helpers are stable callbacks; re-running on site change only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.site])

  /**
   * The enemy Operator token on the timeline drives the raycast Operator,
   * so scrubbing moves the angle. Dragging the OP pins it (the user's
   * intent wins) until the next seek releases it.
   */
  const opToken = timeline.players.find((p) => p.id === ENEMY_OP_ID)!
  const operators = useMemo(() => {
    if (sandbox.operatorPinned) return sandbox.operators
    return sandbox.operators.map((op, i) =>
      i === 0
        ? { ...op, position: opToken.at, aimAngle: opToken.facing }
        : op,
    )
  }, [sandbox.operators, sandbox.operatorPinned, opToken])

  const seek = useCallback(
    (next: number) => {
      timeline.setT(next)
      sandbox.releaseOperator()
    },
    [timeline, sandbox],
  )

  const smokes = useMemo(() => toSmokeCircles(sandbox.utilities), [sandbox.utilities])

  /** One sightline solve per operator, recomputed only when inputs change. */
  const sightlines = useMemo(() => {
    const map = new Map<string, SightlineResult>()
    for (const operator of operators) {
      map.set(
        operator.id,
        computePlanarSightline({ operator, walls: PREPARED_WALLS, smokes }),
      )
    }
    return map
  }, [operators, smokes])

  const selectedOperator = useMemo(
    () => operators.find((o) => o.id === sandbox.selectedOperatorId) ?? null,
    [operators, sandbox.selectedOperatorId],
  )
  const selectedSightline =
    selectedOperator === null ? null : (sightlines.get(selectedOperator.id) ?? null)

  const blockedPct = selectedSightline?.planarLosBlockedPct ?? 0

  /** Live Sim profiles the team's primary Operator holder. */
  const livePlayer = useMemo(
    () => props.team.players.find((p) => p.role === 'Operator') ?? props.team.players[0]!,
    [props.team],
  )

  const livePredictions = useMemo(
    () =>
      computeReactionDistribution({
        samples: livePlayer.reactions,
        planarLosBlockedPct: blockedPct,
      }),
    [livePlayer, blockedPct],
  )

  const profiledPlayer = useMemo(
    () => props.team.players.find((p) => p.id === playerId) ?? props.team.players[0]!,
    [props.team, playerId],
  )

  const profilePredictions = useMemo(
    () =>
      computeReactionDistribution({
        samples: profiledPlayer.reactions,
        planarLosBlockedPct: blockedPct,
      }),
    [profiledPlayer, blockedPct],
  )

  // Report the sample size behind the pinned plan up to the Timeout HUD.
  useEffect(() => {
    props.onPinnedSampleCount(livePlayer.reactions.length)
  }, [livePlayer, props])

  const textBrief = useMemo(() => {
    const top = livePredictions[0]
    const lines: string[] = [
      'TIMEOUT — Tactical Brief',
      `Map: Ascent (original schematic) · Side: ${props.side} · Site: ${props.site}`,
      `Opponent: ${props.team.name}`,
      '',
      `Observer: ${selectedOperator?.label ?? 'n/a'} (${selectedOperator?.plane ?? 'n/a'} plane)`,
      `Planar LOS Blocked (2D approx.): ${blockedPct.toFixed(1)}%`,
      '',
      'Predicted reaction:',
    ]
    for (const result of livePredictions) {
      const pct =
        result.probability === null
          ? 'no estimate (insufficient data)'
          : `${(result.probability * 100).toFixed(1)}%`
      lines.push(`  - ${result.reaction}: ${pct} (n=${result.sampleCount})`)
    }
    lines.push('', `Counter tip: ${counterTipFor(blockedPct, top)}`)
    if (selectedSightline?.elevatedAngleUnblockedWarning === true) {
      lines.push(
        '',
        'WARNING: the observer holds an ELEVATED angle that your ground-level',
        'smoke does NOT block. This sightline is still open.',
      )
    }
    lines.push(
      '',
      'Data note: cast origin and view direction are recorded data; landing',
      'zones shown in the sandbox are simulated by the coach. GRID does not',
      'record ability landing positions.',
    )
    return lines.join('\n')
  }, [
    livePredictions,
    props.side,
    props.site,
    props.team.name,
    selectedOperator,
    blockedPct,
    selectedSightline,
  ])

  const copyBrief = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(textBrief)
      props.onToast('Text brief copied to clipboard')
    } catch {
      props.onToast('Clipboard blocked by the browser', 'error')
    }
  }, [textBrief, props])

  /**
   * Rasterize the live SVG to a PNG.
   *
   * CSS custom properties do not survive serialization, so every `var(--x)`
   * is resolved against the document root before the blob is built.
   */
  const downloadPng = useCallback(() => {
    const source = svgRef.current
    if (source === null) {
      props.onToast('Canvas not ready', 'error')
      return
    }

    const clone = source.cloneNode(true) as SVGSVGElement
    clone.setAttribute('width', String(MAP_SIZE))
    clone.setAttribute('height', String(MAP_SIZE))

    const root = getComputedStyle(document.documentElement)
    let markup = new XMLSerializer().serializeToString(clone)
    markup = markup.replace(/var\(--([a-z0-9-]+)\)/g, (_match, name: string) => {
      const value = root.getPropertyValue(`--${name}`).trim()
      return value === '' ? '#8899aa' : value
    })

    const svgBlob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    const image = new Image()

    image.onload = () => {
      const scale = 2
      const canvas = document.createElement('canvas')
      canvas.width = MAP_SIZE * scale
      canvas.height = MAP_SIZE * scale
      const ctx = canvas.getContext('2d')
      if (ctx === null) {
        URL.revokeObjectURL(url)
        props.onToast('Could not create the image', 'error')
        return
      }
      ctx.fillStyle = root.getPropertyValue('--bg-0').trim() || '#0a0e14'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)

      canvas.toBlob((blob) => {
        if (blob === null) {
          props.onToast('Could not create the image', 'error')
          return
        }
        const pngUrl = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = pngUrl
        anchor.download = 'timeout-tactical.png'
        anchor.click()
        URL.revokeObjectURL(pngUrl)
        props.onToast('Tactical PNG downloaded')
      }, 'image/png')
    }

    image.onerror = () => {
      URL.revokeObjectURL(url)
      props.onToast('Could not rasterize the map', 'error')
    }

    image.src = url
  }, [props])

  /**
   * Run the solver against the CURRENT board and drop its plan.
   *
   * The solver is handed the same walls, operators and samples the panel is
   * reading, so the delta pill and the Live Sim numbers can never disagree.
   * `applyAutoCounter` takes one undo snapshot, so Ctrl+Z reverts the whole
   * plan rather than leaving half of it behind.
   */
  const runAutoCounter = useCallback(() => {
    setSolving(true)
    const result = solveAutoCounter({
      operators,
      walls: PREPARED_WALLS,
      existingUtilities: sandbox.utilities,
      charges: sandbox.remaining,
      samples: livePlayer.reactions,
      smokeRadius: UTILITY_RADIUS.smoke,
      reconRadius: UTILITY_RADIUS.recon,
      landmarks: MAP_CALLOUTS.map((c) => ({
        name: c.name,
        position: c.position,
        plane: c.plane,
      })),
    })

    const ids = sandbox.applyAutoCounter(result.placements)
    setAutoResult(result)
    setRecentIds(ids)
    setPromptDismissed(true)
    setSolving(false)

    props.onToast(
      result.placements.length === 0
        ? 'No placement improves this angle'
        : `Auto-Counter placed ${result.placements.length} piece(s)`,
      result.placements.length === 0 ? 'error' : 'ok',
    )
  }, [sandbox, operators, livePlayer, props])
  const handlePlace = useCallback(
    (point: Vec2) => {
      if (armed === null) return
      sandbox.placeUtility(armed, point)
      setArmed(null)
    },
    [armed, sandbox],
  )

  const highlightSpots = spotsShown ? profiledPlayer.favoriteSpots : []
  const isEmptyBoard = sandbox.utilities.length === 0
  const showPrompt = !promptDismissed && isEmptyBoard
  const isEmpty = sandbox.utilities.length === 0

  return (
    <div className="sandbox">
      <LeftPanel
        armed={armed}
        onArm={setArmed}
        remaining={sandbox.remaining}
        layers={sandbox.layers}
        onToggleLayer={sandbox.toggleLayer}
        activePresetId={sandbox.activePresetId}
        onLoadPreset={(preset) => {
          sandbox.loadPreset(preset)
          props.onToast(`Loaded preset: ${preset.name}`)
        }}
        canUndo={sandbox.canUndo}
        onUndo={sandbox.undo}
        onClear={() => {
          sandbox.clearUtility()
          props.onToast('Utility cleared — Undo restores it')
        }}
        hasUtility={!isEmpty}
        onAutoCounter={runAutoCounter}
        autoCounterBusy={solving}
        onPinToTimeout={() => {
          props.onPinnedSampleCount(livePlayer.reactions.length)
          props.onToast('Setup pinned as the active Timeout recommendation')
        }}
      />

      <section className="panel">
        <MapCanvas
          onSvgRef={(element) => { svgRef.current = element }}
          utilities={sandbox.utilities}
          operators={operators}
          sightlines={sightlines}
          castEvents={sandbox.layers.castOrigin ? props.team.castEvents : []}
          layers={sandbox.layers}
          viewport={view.viewport}
          spaceHeld={view.spaceHeld}
          compare={compare}
          selectedUtilityId={sandbox.selectedUtilityId}
          selectedOperatorId={sandbox.selectedOperatorId}
          highlightSpots={highlightSpots}
          recentIds={recentIds}
          players={timeline.players}
          focusPlayerId={ENEMY_OP_ID}
          dimOthers={dimOthers}
          armed={armed}
          onPlace={handlePlace}
          onSelectUtility={sandbox.setSelectedUtilityId}
          onSelectOperator={(id) => {
            sandbox.setSelectedOperatorId(id)
            setTab('op-profiler')
          }}
          onBeginDrag={sandbox.beginDrag}
          onMoveUtility={sandbox.moveUtility}
          onMoveOperator={sandbox.moveOperator}
          onResize={sandbox.resizeUtility}
          onToggleLock={sandbox.toggleLock}
          onTogglePlane={sandbox.togglePlane}
          onDelete={sandbox.deleteUtility}
          onPanStart={view.beginPan}
          onPanMove={view.movePan}
          onPanEnd={view.endPan}
          onWheel={view.onWheel}
        >
          <button
            className="hold-compare"
            aria-pressed={compare}
            onPointerDown={() => setCompare(true)}
            onPointerUp={() => setCompare(false)}
            onPointerLeave={() => setCompare(false)}
            onClick={() => setCompare((prev) => !prev)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') setCompare(true)
            }}
            onKeyUp={() => setCompare(false)}
            title="Hold to reveal the unblocked baseline sightline (click to toggle)"
          >
            <Eye size={15} /> {compare ? 'BEFORE vs AFTER' : 'Hold to Compare'}
          </button>

          <ScoreChip
            t={timeline.t}
            phase={timeline.phase}
            attackScore={3}
            defenseScore={1}
          />

          <div className="canvas-toolbar">
            <button
              onClick={() => setDimOthers((prev) => !prev)}
              aria-pressed={dimOthers}
              title={
                dimOthers
                  ? 'Showing all ten players dimmed except the Operator'
                  : 'Showing all ten players at full strength'
              }
              aria-label="Toggle focus on the Operator duel"
            >
              <Users size={14} />
            </button>
            <button onClick={view.zoomIn} aria-label="Zoom in" title="Zoom in">
              <Plus size={14} />
            </button>
            <button onClick={view.zoomOut} aria-label="Zoom out" title="Zoom out">
              <Minus size={14} />
            </button>
            <button onClick={view.reset} aria-label="Reset view" title="Reset zoom and pan">
              <RotateCcw size={14} />
            </button>
          </div>

          {showPrompt && (
            <div className="canvas-prompt" role="note">
              <Zap size={15} aria-hidden />
              <span>
                Drag a <strong>Smoke</strong> into the red beam — or hit
              </span>
              <button className="cta-auto cta-auto--sm" onClick={runAutoCounter}>
                <Zap size={13} /> Auto-Counter
              </button>
              <button className="canvas-prompt__alt" onClick={sandbox.loadSampleSetup}>
                Load scenario
              </button>
              <button
                className="canvas-prompt__close"
                onClick={() => setPromptDismissed(true)}
                aria-label="Dismiss hint"
              >
                <X size={13} />
              </button>
            </div>
          )}

          {autoResult !== null && (
            <AutoCounterPill result={autoResult} onDismiss={() => setAutoResult(null)} />
          )}

          <div className="canvas-hint">
            {compare
              ? 'COMPARING — magenta ring = blocked by your smoke · cyan area = still visible'
              : 'Space + drag to pan · wheel to zoom · drag utility and the OP node'}
          </div>


        </MapCanvas>

        <RoundScrubber
          t={timeline.t}
          onSeek={seek}
          playing={timeline.playing}
          onTogglePlay={timeline.togglePlay}
          speed={timeline.speed}
          onCycleSpeed={timeline.cycleSpeed}
          phase={timeline.phase}
        />
      </section>

      <RightPanel tab={tab} onTabChange={setTab}>
        {tab === 'live-sim' ? (
          <LiveSimTab
            operator={selectedOperator}
            sightline={selectedSightline}
            predictions={livePredictions}
            counterTip={counterTipFor(blockedPct, livePredictions[0])}
            onSendToTimeout={() => {
              props.onPinnedSampleCount(livePlayer.reactions.length)
              props.onToast('Sent to Timeout — press CALL TIMEOUT to open the HUD')
            }}
          />
        ) : (
          <OpProfilerTab
            team={props.team}
            player={profiledPlayer}
            predictions={profilePredictions}
            onSelectPlayer={(id) => {
              setPlayerId(id)
              setSpotsShown(false)
            }}
            spotsShown={spotsShown}
            onToggleSpots={() => setSpotsShown((prev) => !prev)}
          />
        )}
      </RightPanel>

      {props.exportOpen && (
        <ExportModal
          onDownloadPng={downloadPng}
          onCopyBrief={copyBrief}
          briefPreview={textBrief}
          onClose={props.onCloseExport}
        />
      )}
    </div>
  )
}
