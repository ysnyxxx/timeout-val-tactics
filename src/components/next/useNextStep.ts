import { useMemo, useState } from 'react'

import type { CounterPlan, OurPlayer, Route, Swap } from '../../data/counter.ts'
import { buildCounter, ourAgents, ourFive, ourTeamId, routeNames, swapFor, topPlans, withSight } from '../../data/counter.ts'
import type { TeamScout } from '../../data/scout.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { useScoutFile } from '../../hooks/useScoutFile.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'
import type { Rival } from '../tactics/useRival.ts'

/** What the coach changed in one plan. */
interface Change {
  readonly route?: Route
  readonly aim?: number
  readonly center?: Vec2
}

/** More than this can't be read in a timeout. */
const MOST = 5
const NO_FIVE: readonly OurPlayer[] = []
const NO_PLANS: readonly CounterPlan[] = []

export interface NextStep {
  /** The answer to the opened habit. Null when none is open, or there is nothing to do about it. */
  readonly plan: CounterPlan | null
  /** Answers to the clearest habits of the roster on screen, for this side. */
  readonly plans: readonly CounterPlan[]
  readonly plansFor: (side: Side, most: number) => readonly CounterPlan[]
  readonly five: readonly OurPlayer[]
  readonly swap: Swap | null
  readonly file: TeamScout | null
  readonly change: (id: string, next: Change) => void
  /** Put the smoke back on its best spot. */
  readonly best: (plan: CounterPlan) => void
  /** Goes up each time the smoke should drop again. */
  readonly run: number
  readonly again: () => void
}

/**
 * Turns the habit that is open in the enemy panel into a plan. It reads the
 * very same rounds the panel shows, so the numbers always match the roster.
 */
export function useNextStep(rival: Rival, map: MapTactics, roster: readonly string[]): NextStep {
  const { team, mine, data, slice, side, insight, matches } = rival
  const active = team !== null && !mine
  const ours = useScoutFile(active ? ourTeamId(team) : null)
  const file = useScoutFile(active ? team.id : null)
  const five = useMemo(() => (ours === null ? NO_FIVE : ourFive(ours, roster)), [ours, roster])
  const [changes, setChanges] = useState<Readonly<Record<string, Change>>>({})
  const [run, setRun] = useState(0)

  // The two sides of the same roster, without what the coach changed.
  const input = useMemo(
    () => (!active || data === null || slice === null || five.length === 0 ? null : { team, mapId: map.id, data, slice, map, players: five }),
    [active, team, map, data, slice, five],
  )
  const base = useMemo(() => (input === null || insight === null ? null : buildCounter({ ...input, side, insight })), [input, side, insight])
  const list = useMemo(() => (input === null ? NO_PLANS : topPlans({ ...input, side }, MOST)), [input, side])

  // Another roster is another plan, so its changes don't carry over.
  const keyOf = (id: string) => `${matches}|${id}`
  const changed = (plan: CounterPlan): CounterPlan => {
    const change = changes[keyOf(plan.id)]
    if (change === undefined) return plan
    const moved = change.aim === undefined && change.center === undefined ? plan : withSight(plan, map, change)
    return { ...moved, route: routeNames(moved) === null ? 'through' : (change.route ?? 'through') }
  }
  const change = (id: string, next: Change) => setChanges((all) => ({ ...all, [keyOf(id)]: { ...all[keyOf(id)], ...next } }))
  const plan = base === null ? null : changed(base)
  const again = () => setRun((n) => n + 1)
  return {
    plan, plans: list.map(changed), five, file, change, run, again,
    plansFor: (of, most) => (input === null ? NO_PLANS : of === side ? list.slice(0, most) : topPlans({ ...input, side: of }, most)).map(changed),
    swap: useMemo(() => (base === null || ours === null ? null : swapFor(base, map, five, ourAgents(ours))), [base, map, five, ours]),
    best: (p) => {
      change(p.id, { center: withSight(p, map, { best: true }).smoke!.center })
      again()
    },
  }
}
