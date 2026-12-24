/**
 * Where one team usually is in each phase, for all its maps and for each of
 * its rosters.
 *
 * `teamplay/<map>.json` is built by `scripts/build_proplay.py` from the
 * hackathon's GRID data, for the teams on the Scout screen. It holds totals
 * per team and agent only.
 */
import type { Positions } from './proPlay.ts'

/** Team id, then 'all' or the agents of a roster, sorted and joined with commas. */
export type TeamPlay = Readonly<Record<string, Readonly<Record<string, Positions>>>>

const FILES = import.meta.glob<{ default: TeamPlay }>('./teamplay/*.json')

export async function loadTeamPlay(mapId: string): Promise<TeamPlay> {
  return (await FILES[`./teamplay/${mapId}.json`]!()).default
}
