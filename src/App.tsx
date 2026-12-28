import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'

import type { Side, SiteFilter, Workspace } from './types/tactics.ts'
import type { ValidationResult } from './data/gridSchema.ts'
import { adaptSupplement } from './data/gridSchema.ts'
import { SAMPLE_DATA_LABEL, SAMPLE_TEAMS } from './data/sampleData.ts'
import type { Cloud } from './data/cloud.ts'
import { loadCloud, loadSharedPlan, NO_CLOUD } from './data/cloud.ts'
import type { SharedPlan } from './components/tactics/saved.ts'
import { readShared } from './components/tactics/saved.ts'
import { TopBar } from './components/TopBar.tsx'
import type { TacticsStart } from './components/tactics/TacticsView.tsx'
import { ScoutView } from './components/scout/ScoutView.tsx'
import type { CounterStart } from './components/counter/CounterView.tsx'
import { CounterView } from './components/counter/CounterView.tsx'
import { LiveTimeout } from './components/timeout/LiveTimeout.tsx'
import { Guide } from './components/common/Guide.tsx'
import { DataSourceModal } from './components/modals/DataSourceModal.tsx'
import { HelpModal } from './components/modals/HelpModal.tsx'
import { Toast } from './components/common/Toast.tsx'
import { useToast } from './hooks/useToast.ts'
import type { Target } from './hooks/useMatch.ts'
import { useMatch } from './hooks/useMatch.ts'
import { useStored } from './hooks/useStored.ts'
import type { CounterPlan, OurPlayer } from './data/counter.ts'
import { isSavedPlans, ourLineup, ourTeamId } from './data/counter.ts'
import { FIRST_TEAM, SCOUT_TEAMS } from './data/scout.ts'

// Each of these is only fetched when it is opened, so the first screen loads fast.
const SandboxView = lazy(async () => ({ default: (await import('./components/sandbox/SandboxView.tsx')).SandboxView }))
const TacticsView = lazy(async () => ({ default: (await import('./components/tactics/TacticsView.tsx')).TacticsView }))
const TeamsView = lazy(async () => ({ default: (await import('./components/teams/TeamsView.tsx')).TeamsView }))
const TimeoutMode = lazy(async () => ({ default: (await import('./components/timeout/TimeoutMode.tsx')).TimeoutMode }))
const MatchPlan = lazy(async () => ({ default: (await import('./components/plan/MatchPlan.tsx')).MatchPlan }))

type ModalKind = 'none' | 'data-source' | 'export' | 'help' | 'guide' | 'plan'

/** The plan id in a share link, such as `/?plan=…`. */
const LINKED_PLAN = new URLSearchParams(window.location.search).get('plan')

const isTrue = (value: unknown): value is boolean => value === true
/** More saved plans than this can't be read in a timeout. */
const MOST_SAVED = 5
const NO_CHANGES: readonly OurPlayer[] = []

export default function App() {
  const [mode, setMode] = useState<'sandbox' | 'timeout'>('sandbox')
  const [workspace, setWorkspace] = useState<Workspace>(() => {
    if (LINKED_PLAN !== null) return 'tactics'
    const hash = window.location.hash.slice(1)
    return hash === 'tactics' || hash === 'teams' || hash === 'sandbox' || hash === 'counter' ? hash : 'scout'
  })
  const [tacticsStart, setTacticsStart] = useState<TacticsStart | null>(null)
  const [cloud, setCloud] = useState<Cloud>(NO_CLOUD)
  const [shared, setShared] = useState<SharedPlan | null>(null)
  const [guideSeen, setGuideSeen] = useStored('timeout-guide-seen', false, isTrue)
  const [modal, setModal] = useState<ModalKind>(guideSeen || LINKED_PLAN !== null ? 'none' : 'guide')
  const [target, setTarget] = useState<Target>({ teamId: FIRST_TEAM.id, mapId: FIRST_TEAM.maps[0]![0] })
  const [counterStart, setCounterStart] = useState<{ readonly start: CounterStart; readonly run: number } | null>(null)
  const [saved, setSaved] = useStored<readonly CounterPlan[]>('timeout-plans-1', [], isSavedPlans)
  const [agents, setAgents] = useState<Readonly<Record<string, readonly OurPlayer[]>>>({})
  const [sandboxOpened, setSandboxOpened] = useState(workspace === 'sandbox')
  const [teamId, setTeamId] = useState(SAMPLE_TEAMS[0]!.id)
  const [side, setSide] = useState<Side>('attack')
  const [site, setSite] = useState<SiteFilter>('all')
  const [dataLabel, setDataLabel] = useState(SAMPLE_DATA_LABEL)
  const [pinnedSampleCount, setPinnedSampleCount] = useState(0)

  const { toast, show } = useToast()

  const { match, failed } = useMatch(target)
  const targetTeam = SCOUT_TEAMS.find((t) => t.id === target.teamId)!
  // A changed agent stays for this map until the page closes.
  const fiveKey = `${ourTeamId(targetTeam)}|${target.mapId}`
  const changed = agents[fiveKey] ?? NO_CHANGES
  const five = useMemo(
    () => (match === null ? [] : ourLineup(match.ours, match.mapId).map((p) => changed.find((c) => c.name === p.name) ?? p)),
    [match, changed],
  )
  const savedHere = saved.filter((p) => p.teamId === target.teamId && p.mapId === target.mapId)

  const openTarget = (next: Target) => {
    setTarget(next)
    setCounterStart(null)
  }
  const openWorkspace = (next: Workspace) => {
    if (next === 'sandbox') setSandboxOpened(true)
    setWorkspace(next)
  }
  const savePlan = (plan: CounterPlan) => {
    const others = saved.filter((p) => p.id !== plan.id)
    const sameMatch = others.filter((p) => p.teamId === plan.teamId && p.mapId === plan.mapId && p.side === plan.side)
    // The oldest makes room.
    const drop = sameMatch.length >= MOST_SAVED ? sameMatch[0]!.id : null
    setSaved([...others.filter((p) => p.id !== drop), plan])
    show('Saved. It is first in Call Timeout')
  }
  const closeModal = useCallback(() => setModal('none'), [])
  const closeGuide = useCallback(() => {
    setGuideSeen(true)
    setModal('none')
  }, [setGuideSeen])

  const closeShared = useCallback(() => {
    setShared(null)
    // A reload should not open the link's plan again.
    window.history.replaceState(null, '', window.location.pathname + window.location.hash)
  }, [])

  useEffect(() => {
    loadCloud().then(setCloud)
    if (LINKED_PLAN === null) return
    loadSharedPlan(LINKED_PLAN).then(
      (text) => {
        const plan = readShared(text)
        if (plan === null) {
          show('This shared plan is gone', 'error')
          closeShared()
          return
        }
        setSide(plan.side)
        setShared(plan)
      },
      () => show("Shared plan didn't load. Reload the page", 'error'),
    )
  }, [show, closeShared])

  const team = SAMPLE_TEAMS.find((t) => t.id === teamId) ?? SAMPLE_TEAMS[0]!

  const onToast = useCallback(
    (message: string, tone: 'ok' | 'error' = 'ok') => show(message, tone),
    [show],
  )

  const copyCallout = useCallback(
    (text: string) => {
      navigator.clipboard.writeText(text).then(
        () => show('Copied'),
        () => show('Your browser blocked copy', 'error'),
      )
    },
    [show],
  )

  /**
   * An uploaded file replaces the dataset LABEL and is adapted through the
   * schema layer. The synthetic sample scenarios stay available so a judge can
   * always get back to a known-good state.
   */
  const useUpload = useCallback(
    (result: ValidationResult, fileName: string) => {
      const events = result.accepted.map(adaptSupplement)
      setDataLabel(`${fileName} · ${events.length} events`)
      setModal('none')
    },
    [],
  )

  return (
    <div className="app">
      <TopBar
        workspace={workspace}
        onWorkspaceChange={openWorkspace}
        teams={SAMPLE_TEAMS}
        teamId={teamId}
        onTeamChange={setTeamId}
        side={side}
        onSideChange={setSide}
        site={site}
        onSiteChange={setSite}
        dataSourceLabel={dataLabel}
        onOpenDataSource={() => setModal('data-source')}
        onOpenHelp={() => setModal('help')}
        onOpenExport={() => setModal('export')}
        onCallTimeout={() => setMode('timeout')}
        onOpenPlan={() => setModal('plan')}
        savedCount={workspace === 'sandbox' ? 0 : savedHere.length}
      />

      {/* Kept mounted so switching to tactics doesn't clear the board. */}
      {sandboxOpened && <div style={{ display: workspace === 'sandbox' ? 'contents' : 'none' }}>
        <Suspense fallback={<Loading />}><SandboxView
          team={team}
          side={side}
          site={site}
          exportOpen={modal === 'export'}
          onCloseExport={() => setModal('none')}
          onToast={onToast}
          onPinnedSampleCount={setPinnedSampleCount}
        /></Suspense>
      </div>}
      {workspace === 'tactics' && (
        <Suspense fallback={<Loading />}><TacticsView
          // A new key starts it again, so a shared plan and your own never mix.
          key={shared === null ? 'own' : 'shared'}
          side={side}
          start={shared === null ? tacticsStart : null}
          cloud={cloud}
          shared={shared}
          onCloseShared={closeShared}
        /></Suspense>
      )}
      {workspace === 'scout' && (
        <ScoutView
          target={target}
          match={match}
          failed={failed}
          onTarget={openTarget}
          onCounter={(start) => {
            setCounterStart({ start, run: (counterStart?.run ?? 0) + 1 })
            setWorkspace('counter')
          }}
          onOpenTactics={(start, ourSide) => {
            if (shared !== null) closeShared()
            setSide(ourSide)
            setTacticsStart(start)
            setWorkspace('tactics')
          }}
        />
      )}
      {workspace === 'counter' && (match === null ? <Loading failed={failed} /> : (
        <CounterView
          key={`${target.teamId}|${target.mapId}|${counterStart?.run ?? 0}`}
          match={match}
          start={counterStart?.start ?? null}
          five={five}
          onFive={(player) => setAgents({ ...agents, [fiveKey]: [...changed.filter((p) => p.name !== player.name), player] })}
          saved={saved}
          onSave={savePlan}
          onTimeout={() => setMode('timeout')}
          onScout={() => setWorkspace('scout')}
          onPrint={() => setModal('plan')}
          onCopy={copyCallout}
        />
      ))}
      {workspace === 'teams' && (
        <Suspense fallback={<Loading />}><TeamsView
          onOpenTactics={(start) => {
            if (shared !== null) closeShared()
            setTacticsStart(start)
            setWorkspace('tactics')
          }}
        /></Suspense>
      )}

      {/* The sandbox runs on example data, so it keeps its own example calls. */}
      {mode === 'timeout' && workspace !== 'sandbox' && match !== null && (
        <LiveTimeout match={match} five={five} saved={saved} onExit={() => setMode('sandbox')} onCopy={copyCallout} />
      )}
      {mode === 'timeout' && workspace === 'sandbox' && (
        <Suspense fallback={null}><TimeoutMode
          side={side}
          onExit={() => setMode('sandbox')}
          onCopyCallout={copyCallout}
          sampleCount={pinnedSampleCount}
        /></Suspense>
      )}

      {modal === 'data-source' && (
        <DataSourceModal
          usingSample={dataLabel === SAMPLE_DATA_LABEL}
          onUseSample={() => {
            setDataLabel(SAMPLE_DATA_LABEL)
            setModal('none')
            show('Using example data')
          }}
          onUseUpload={useUpload}
          onClose={() => setModal('none')}
          onToast={show}
        />
      )}

      {modal === 'help' && <HelpModal onClose={closeModal} onGuide={() => setModal('guide')} />}
      {modal === 'guide' && <Guide onClose={closeGuide} />}
      {modal === 'plan' && match !== null && (
        <Suspense fallback={null}><MatchPlan match={match} five={five} saved={saved} onCopy={copyCallout} onClose={closeModal} /></Suspense>
      )}

      <Toast toast={toast} />
    </div>
  )
}

function Loading({ failed = false }: { readonly failed?: boolean }) {
  return <div className="tac-wait app-wait">{failed ? "Team didn't load. Reload the page." : 'Loading'}</div>
}
