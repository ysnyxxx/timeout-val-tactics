import { useEffect, useState } from 'react'

import { ourTeamId } from '../data/counter.ts'
import type { ScoutTeam, TeamMapScout, TeamScout } from '../data/scout.ts'
import { loadScout, SCOUT_TEAMS } from '../data/scout.ts'
import type { MapTactics } from '../data/tactics.ts'
import { TACTIC_MAPS } from '../data/tactics.ts'

/** Who we play, and where. */
export interface Target {
  readonly teamId: string
  readonly mapId: string
}

export interface Match {
  readonly team: ScoutTeam
  readonly mapId: string
  readonly scout: TeamScout
  readonly data: TeamMapScout
  readonly map: MapTactics
  /** Cloud9 or Cloud9 GC, whichever plays this team. */
  readonly ours: TeamScout
}

/** Everything the scouting screens need for one opponent on one map. */
export function useMatch({ teamId, mapId }: Target): { readonly match: Match | null; readonly failed: boolean } {
  const [state, setState] = useState<{ readonly key: string; readonly match: Match | null } | null>(null)
  const key = `${teamId}|${mapId}`
  useEffect(() => {
    let current = true
    const team = SCOUT_TEAMS.find((t) => t.id === teamId)!
    Promise.all([loadScout(teamId), TACTIC_MAPS.find((m) => m.id === mapId)!.load!(), loadScout(ourTeamId(team))]).then(
      ([scout, map, ours]) => {
        if (current) setState({ key: `${teamId}|${mapId}`, match: { team, mapId, scout, data: scout.maps[mapId]!, map, ours } })
      },
      () => current && setState({ key: `${teamId}|${mapId}`, match: null }),
    )
    return () => {
      current = false
    }
  }, [teamId, mapId])
  // The last match belongs to another team until the new one is in.
  return state?.key === key ? { match: state.match, failed: state.match === null } : { match: null, failed: false }
}
