import { useCallback, useEffect, useMemo, useState } from 'react'

import type {
  LayerToggles,
  OperatorNode,
  PlacedUtility,
  SandboxPreset,
  UtilityKind,
  Vec2,
} from '../types/tactics.ts'
import { SAMPLE_OPERATORS, SANDBOX_PRESETS, SMOKE_RADIUS } from '../data/sampleData.ts'
import type { SuggestedPlacement } from '../engine/autoCounter.ts'
import { toPlaced } from '../engine/autoCounter.ts'

/** Default radius per utility kind, in map units. */
export const UTILITY_RADIUS: Readonly<Record<UtilityKind, number>> = {
  smoke: SMOKE_RADIUS,
  flash: 95,
  recon: 120,
}

/** How many of each utility a coach may place. */
export const UTILITY_BUDGET: Readonly<Record<UtilityKind, number>> = {
  smoke: 4,
  flash: 2,
  recon: 2,
}

interface Snapshot {
  readonly utilities: readonly PlacedUtility[]
  readonly operators: readonly OperatorNode[]
}

const DEFAULT_LAYERS: LayerToggles = {
  opSightlines: true,
  castOrigin: true,
  wallCollision: false,
  calloutNames: true,
}

let idCounter = 0
function nextId(kind: string): string {
  idCounter += 1
  return `${kind}-${idCounter}`
}

/**
 * All mutable sandbox state: placed utilities, operator positions, selection,
 * layer toggles, and a real undo stack.
 *
 * Undo snapshots utilities AND operators together, so undoing after dragging
 * the enemy OP restores the angle too.
 */
export function useSandboxState() {
  const [utilities, setUtilities] = useState<readonly PlacedUtility[]>([])
  /**
   * First load shows ONE ground Operator holding A Site.
   *
   * A single clean red cone reads instantly and gives Auto-Counter an
   * immediately satisfying result. The elevated Heaven case - our honesty
   * showcase - is one click away via the "A Execute vs OP" preset.
   */
  const [operators, setOperators] = useState<readonly OperatorNode[]>([
    SAMPLE_OPERATORS.find((o) => o.id === 'op-a-main') ?? SAMPLE_OPERATORS[0]!,
  ])
  const [selectedUtilityId, setSelectedUtilityId] = useState<string | null>(null)
  const [selectedOperatorId, setSelectedOperatorId] = useState<string>(
    SAMPLE_OPERATORS.find((o) => o.id === 'op-a-main')?.id ?? SAMPLE_OPERATORS[0]!.id,
  )
  const [layers, setLayers] = useState<LayerToggles>(DEFAULT_LAYERS)
  const [undoStack, setUndoStack] = useState<readonly Snapshot[]>([])
  const [activePresetId, setActivePresetId] = useState<string | null>(null)
  /**
   * True once the coach has dragged the Operator by hand.
   *
   * While pinned, the round scrubber stops driving the Operator - a manual
   * drag is an explicit intent and should not be silently overwritten by
   * playback. Seeking the scrubber releases the pin again.
   */
  const [operatorPinned, setOperatorPinned] = useState(false)

  const pushUndo = useCallback(
    (snapshot: Snapshot) => {
      // Cap the stack so a long drag session cannot grow without bound.
      setUndoStack((prev) => [...prev.slice(-49), snapshot])
    },
    [],
  )

  const snapshotNow = useCallback(
    (): Snapshot => ({ utilities, operators }),
    [utilities, operators],
  )

  const placeUtility = useCallback(
    (kind: UtilityKind, center: Vec2) => {
      pushUndo(snapshotNow())
      setUtilities((prev) => {
        const used = prev.filter((u) => u.kind === kind).length
        if (used >= UTILITY_BUDGET[kind]) return prev
        return [
          ...prev,
          {
            id: nextId(kind),
            kind,
            center,
            radius: UTILITY_RADIUS[kind],
            plane: 'ground',
            locked: false,
          },
        ]
      })
      setActivePresetId(null)
    },
    [pushUndo, snapshotNow],
  )

  /** Live drag: does NOT push undo per frame, only on drag start. */
  const moveUtility = useCallback((id: string, center: Vec2) => {
    setUtilities((prev) =>
      prev.map((u) => (u.id === id && !u.locked ? { ...u, center } : u)),
    )
  }, [])

  const resizeUtility = useCallback(
    (id: string, delta: number) => {
      pushUndo(snapshotNow())
      setUtilities((prev) =>
        prev.map((u) =>
          u.id === id
            ? { ...u, radius: Math.min(200, Math.max(15, u.radius + delta)) }
            : u,
        ),
      )
    },
    [pushUndo, snapshotNow],
  )

  const toggleLock = useCallback(
    (id: string) => {
      pushUndo(snapshotNow())
      setUtilities((prev) =>
        prev.map((u) => (u.id === id ? { ...u, locked: !u.locked } : u)),
      )
    },
    [pushUndo, snapshotNow],
  )

  const togglePlane = useCallback(
    (id: string) => {
      pushUndo(snapshotNow())
      setUtilities((prev) =>
        prev.map((u) =>
          u.id === id
            ? {
                ...u,
                plane: u.plane === 'ground' ? 'elevated' : 'ground',
                blocksElevated: false,
              }
            : u,
        ),
      )
    },
    [pushUndo, snapshotNow],
  )

  const deleteUtility = useCallback(
    (id: string) => {
      pushUndo(snapshotNow())
      setUtilities((prev) => prev.filter((u) => u.id !== id))
      setSelectedUtilityId((prev) => (prev === id ? null : prev))
    },
    [pushUndo, snapshotNow],
  )

  const moveOperator = useCallback((id: string, position: Vec2) => {
    setOperatorPinned(true)
    setOperators((prev) =>
      prev.map((o) => (o.id === id ? { ...o, position } : o)),
    )
  }, [])

  /** Hand the Operator back to the round timeline. */
  const releaseOperator = useCallback(() => setOperatorPinned(false), [])

  const clearUtility = useCallback(() => {
    pushUndo(snapshotNow())
    setUtilities([])
    setSelectedUtilityId(null)
    setActivePresetId(null)
  }, [pushUndo, snapshotNow])

  const loadPreset = useCallback(
    (preset: SandboxPreset) => {
      pushUndo(snapshotNow())
      setUtilities(preset.utilities)
      setOperators(preset.operators)
      setSelectedUtilityId(null)
      setSelectedOperatorId(preset.operators[0]?.id ?? SAMPLE_OPERATORS[0]!.id)
      setActivePresetId(preset.id)
      setOperatorPinned(true)
    },
    [pushUndo, snapshotNow],
  )

  const loadSampleSetup = useCallback(() => {
    loadPreset(SANDBOX_PRESETS[0]!)
  }, [loadPreset])

  /**
   * Drop the solver's suggested utility onto the board.
   *
   * Takes ONE undo snapshot for the whole plan, so a single Ctrl+Z reverts
   * every auto-placed piece together - a half-undone plan would be worse than
   * no undo at all. The new ids are marked `auto-` so the canvas can animate
   * them in.
   */
  const applyAutoCounter = useCallback(
    (placements: readonly SuggestedPlacement[]): readonly string[] => {
      if (placements.length === 0) return []
      pushUndo(snapshotNow())

      const placed = placements.map((placement) =>
        toPlaced(placement, nextId(`auto-${placement.kind}`)),
      )
      setUtilities((prev) => [...prev, ...placed])
      setSelectedUtilityId(null)
      setActivePresetId(null)
      return placed.map((p) => p.id)
    },
    [pushUndo, snapshotNow],
  )

  const undo = useCallback(() => {
    setUndoStack((prev) => {
      const last = prev[prev.length - 1]
      if (last === undefined) return prev
      setUtilities(last.utilities)
      setOperators(last.operators)
      setSelectedUtilityId(null)
      return prev.slice(0, -1)
    })
  }, [])

  /** Begin a drag: snapshot once so undo restores the pre-drag position. */
  const beginDrag = useCallback(() => {
    pushUndo(snapshotNow())
  }, [pushUndo, snapshotNow])

  const toggleLayer = useCallback((key: keyof LayerToggles) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }))
  }, [])

  // Ctrl+Z / Cmd+Z and Delete.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable === true) {
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        undo()
        return
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectedUtilityId !== null
      ) {
        event.preventDefault()
        deleteUtility(selectedUtilityId)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, deleteUtility, selectedUtilityId])

  const selectedUtility = useMemo(
    () => utilities.find((u) => u.id === selectedUtilityId) ?? null,
    [utilities, selectedUtilityId],
  )

  const remaining = useMemo(() => {
    return {
      smoke: UTILITY_BUDGET.smoke - utilities.filter((u) => u.kind === 'smoke').length,
      flash: UTILITY_BUDGET.flash - utilities.filter((u) => u.kind === 'flash').length,
      recon: UTILITY_BUDGET.recon - utilities.filter((u) => u.kind === 'recon').length,
    }
  }, [utilities])

  return {
    utilities,
    operators,
    layers,
    remaining,
    selectedUtility,
    selectedUtilityId,
    selectedOperatorId,
    activePresetId,
    canUndo: undoStack.length > 0,
    setSelectedUtilityId,
    setSelectedOperatorId,
    placeUtility,
    moveUtility,
    resizeUtility,
    toggleLock,
    togglePlane,
    deleteUtility,
    moveOperator,
    clearUtility,
    loadPreset,
    loadSampleSetup,
    applyAutoCounter,
    operatorPinned,
    releaseOperator,
    undo,
    beginDrag,
    toggleLayer,
  }
}
