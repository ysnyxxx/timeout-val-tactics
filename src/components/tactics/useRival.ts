import { useCallback, useMemo, useState } from 'react'

import type { Insight, ScoutFilter, ScoutTeam, SpotCount } from '../../data/scout.ts'
import { heatCells, ideas, insights, isGun, isOwnTeam, mapSpots, SCOUT_TEAMS, sliceOf, spotCounts, usesFor } from '../../data/scout.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { goalEnd } from '../scout/goalEnd.ts'
import { bestWindow, goalKind, MIN_ROUNDS, skillGoals } from '../../data/skillGoals.ts'
import type { AgentPlaces, EnemyPin } from '../../data/proPlay.ts'
import { enemySpots, placePins, rosterPins } from '../../data/proPlay.ts'
import type { MapTactics, Phase } from '../../data/tactics.ts'
import { useTeamScout } from '../../hooks/useTeamScout.ts'
import type { Side } from '../../types/tactics.ts'

/** Whose habits the tactics screen shows. Kept while the map changes. */
export interface RivalChoice {
  /** Cloud9's own setup instead of the enemy's. */
  readonly mine: boolean
  /** Null for all pro teams together. Left out until the user picks: then the app picks a team. */
  readonly enemyId?: string | null
  /** Null for the first Cloud9 team with data on the map. */
  readonly ownId: string | null
  readonly heat: boolean
  readonly numbers: boolean
  /** Lines to where a picked skill goes. */
  readonly ends: boolean
}
export const FIRST_CHOICE: RivalChoice = { mine: false, ownId: null, heat: false, numbers: true, ends: true }

export type SkillFilterState = Omit<ScoutFilter, 'side' | 'window'>
const NO_FILTER: SkillFilterState = { show: 'all', ability: null, player: null, agent: null }

const filterOf = ({ show, ability, player, agent }: ScoutFilter): SkillFilterState => ({ show, ability, player, agent })

/** Middle of the round covers two parts of the scout data. */
export type MidWindow = 2 | 3

/** The parts of the scout data (`WINDOWS`) in a phase. Moments that can come at any time have none. */
export const PHASE_WINDOWS: Readonly<Partial<Record<Phase, readonly number[]>>> = {
  setup: [0], start: [1], mid: [2, 3], late: [4], postplant: [5],
}

/** Leviatán Esports, a VCT Americas rival with a lot of data. */
const FIRST_RIVAL = '1611'
const playedOn = (team: ScoutTeam, mapId: string) => team.maps.find(([id]) => id === mapId)?.[1] ?? 0

const MAP_SPOTS = 5
const MAP_GOALS = 6
const PHASE_SPOTS = 3
const HABIT_PINS = 3
const NONE: readonly never[] = []

/** Where the habits listed first happen. One without a place on the map gets no pin, so the map never shows a habit the list doesn't. */
export function habitSpots(found: readonly Insight[]): readonly SpotCount[] {
  return found.slice(0, HABIT_PINS).flatMap((habit) => (habit.spot === null ? [] : [habit.spot]))
}

/** The enemy team, or Cloud9 itself: where they stand and where they use skills, for the phase shown. */
const NO_AGENTS: Readonly<Record<string, AgentPlaces>> = {}

export function useRival(map: MapTactics, ourSide: Side, phase: Phase | null, choice: RivalChoice, reach: ReachMap) {
  const { rivals, ours } = useMemo(() => {
    const here = SCOUT_TEAMS.filter((t) => t.maps.some(([id]) => id === map.id))
    return { rivals: here.filter((t) => !isOwnTeam(t)), ours: here.filter(isOwnTeam) }
  }, [map])
  const mine = choice.mine && ours.length > 0
  const team: ScoutTeam | null = mine
    ? (ours.find((t) => t.id === choice.ownId) ?? ours[0]!)
    : (choice.enemyId === null ? null : rivals.find((t) => t.id === (choice.enemyId ?? FIRST_RIVAL))
        ?? rivals.reduce((a, b) => (playedOn(b, map.id) > playedOn(a, map.id) ? b : a)))
  const side: Side = mine ? ourSide : ourSide === 'attack' ? 'defense' : 'attack'
  /** The picked enemy team has no data here, so another one shows. */
  const swapped = !mine && team !== null && choice.enemyId !== undefined && team.id !== choice.enemyId
  const { loaded, failed } = useTeamScout(team?.id ?? null, map.id)

  const [mid, setMid] = useState<MidWindow>(2)
  const [insightId, setInsightId] = useState<string | null>(null)
  // A roster belongs to one team on one map, and a player or skill to one team and side.
  const [match, setMatch] = useState({ of: '', id: '' })
  const [picked, setPicked] = useState({ of: '', filter: NO_FILTER, listed: NO_FILTER })
  const teamKey = team === null ? '' : `${team.id}-${map.id}`
  const sideKey = `${teamKey}-${side}`
  const filter = picked.of === sideKey ? picked.filter : NO_FILTER
  // The habits follow the filter, but opening a habit does not take the others away.
  const listed = picked.of === sideKey ? picked.listed : NO_FILTER

  const data = loaded?.data ?? null
  // The most used roster, unless the user picked something else.
  const matches = match.of === teamKey ? match.id : (data?.comps.length ?? 0) > 0 ? 'comp-0' : 'once-0'
  const slice = useMemo(() => (data === null ? null : sliceOf(data, matches)), [data, matches])
  const window = phase === null ? null : phase === 'mid' ? mid : (PHASE_WINDOWS[phase]?.[0] ?? null)
  const full = useMemo((): ScoutFilter => ({ ...filter, side, window }), [filter, side, window])

  /** The clearest skill spots in one part of the round. */
  const spotsIn = useMemo(() => {
    const kept = new Map<number, readonly SpotCount[]>()
    if (data !== null && slice !== null) {
      for (const w of Object.values(PHASE_WINDOWS).flat()) {
        kept.set(w, spotCounts(data, slice, { ...filter, side, window: w }).slice(0, PHASE_SPOTS))
      }
    }
    return kept
  }, [data, slice, filter, side])
  const allSpots = useMemo(() => (data === null || slice === null ? NONE : spotCounts(data, slice, full)), [data, slice, full])
  /** The spots with enough rounds to show on the map. */
  const clearSpots = useMemo(() => allSpots.filter((s) => s.rounds >= MIN_ROUNDS), [allSpots])
  const pins = useMemo(
    () => (data === null || slice === null ? NONE : mapSpots(map, data, slice, side, clearSpots.slice(0, MAP_SPOTS))),
    [map, data, slice, side, clearSpots],
  )
  const cells = useMemo(() => (slice === null ? NONE : heatCells(slice, full)), [slice, full])

  // Where the picked skills go. With nothing picked there would be too many lines.
  const isPicked = !isGun(filter.show) && (filter.show !== 'all' || filter.ability !== null || filter.agent !== null || filter.player !== null)
  const goalsIn = useCallback(
    (w: number | null) => (data === null || slice === null ? NONE : skillGoals(map.geometry, data, slice, { ...full, window: w }).filter((g) => goalEnd(g, reach) !== null)),
    [map, reach, data, slice, full],
  )
  const everyGoal = useMemo(() => goalsIn(window), [goalsIn, window])
  const goals = useMemo(() => (isPicked ? everyGoal.slice(0, MAP_GOALS) : NONE), [isPicked, everyGoal])
  /** With no lines in this part of the round, the part that has them. With no use at all, the part with the most. */
  const goalWindow = useMemo(() => {
    if (data === null || slice === null || !isPicked || goals.length > 0) return null
    return bestWindow(goalsIn) ?? (clearSpots.length > 0 ? null : bestWindow((w) => spotCounts(data, slice, { ...full, window: w }).filter((s) => s.rounds >= MIN_ROUNDS)))
  }, [data, slice, full, isPicked, goals, clearSpots, goalsIn])
  /** The picked skills that were used, by how much the aim tells about them. */
  const goalKinds = useMemo(() => {
    const kinds = new Map<ReturnType<typeof goalKind>, readonly string[]>()
    for (const id of slice === null || !isPicked ? [] : new Set(usesFor(slice, full).map((u) => u[3]))) {
      kinds.set(goalKind(id), [...(kinds.get(goalKind(id)) ?? []), id])
    }
    return kinds
  }, [slice, full, isPicked])

  const found = useMemo(
    () => (data === null || slice === null ? NONE : insights(data, slice, { ...listed, side, window: null })),
    [data, slice, side, listed],
  )
  const habitPins = useMemo(
    () => (data === null || slice === null ? NONE : mapSpots(map, data, slice, side, habitSpots(found))),
    [map, data, slice, side, found],
  )
  const insight = found.find((i) => i.id === insightId) ?? null
  const plan = useMemo(
    () => (data === null || slice === null || insight === null ? NONE : ideas({ data, slice, map, side, insight, own: mine })),
    [data, slice, map, side, insight, mine],
  )

  // Where they stand: this team, or all pro teams when none is picked.
  const [kind, number] = matches.split('-')
  const roster = (kind === 'comp' ? data?.comps[Number(number)]?.agents : kind === 'once' ? data?.once[Number(number)] : null) ?? null
  /** This roster was used on one map, so its agents are counted on all maps of the team. */
  const isOnce = kind === 'once'
  const positions = team === null ? map.proPlay.positions : (loaded?.play[kind === 'comp' && roster !== null ? roster.join() : 'all'] ?? null)
  const pinsIn = (p: Phase): readonly EnemyPin[] => (roster === null ? placePins(positions, side, p) : rosterPins(positions, roster, side, p))
  const placesIn = (p: Phase) => (positions === null ? NONE : enemySpots({ positions }, side === 'attack' ? 'defense' : 'attack', p))

  return {
    rivals, ours, mine, team, swapped, side, data, slice, failed, matches, filter, full, window, mid, setMid,
    spotsIn, allSpots, clearSpots, pins, habitPins, cells, goals, everyGoal, goalWindow, goalKinds, isPicked, found, insight, plan, placesIn, pinsIn,
    /** The five agents shown, or null when a patch is picked. */
    roster, isOnce,
    /** Where each of their agents usually is. */
    agentsIn: (p: Phase) => positions?.[side][p]?.agents ?? NO_AGENTS,
    roundsIn: (p: Phase) => positions?.[side][p]?.rounds ?? 0,
    setMatches: (id: string) => {
      setMatch({ of: teamKey, id })
      setPicked({ of: sideKey, filter: NO_FILTER, listed: NO_FILTER })
      setInsightId(null)
    },
    setFilter: (change: Partial<ScoutFilter>) => {
      const next = filterOf({ ...full, ...change })
      const onlyTime = Object.keys(change).every((k) => k === 'window')
      setPicked({ of: sideKey, filter: next, listed: onlyTime ? listed : next })
    },
    /** Some skills or players are filtered out. */
    filtered: filter.show !== 'all' || filter.ability !== null || filter.player !== null || filter.agent !== null,
    clearFilter: () => {
      setPicked({ of: sideKey, filter: NO_FILTER, listed: NO_FILTER })
      setInsightId(null)
    },
    /** Open a habit and show it on the map. */
    openInsight: ({ id, show }: Insight) => {
      setInsightId(id)
      if (show !== null) setPicked({ of: sideKey, filter: filterOf({ ...full, ...show }), listed })
    },
  }
}

export type Rival = ReturnType<typeof useRival>
