import { useEffect, useState } from 'react'

import type { Positions } from '../data/proPlay.ts'
import type { TeamMapScout } from '../data/scout.ts'
import { loadScout } from '../data/scout.ts'
import { loadTeamPlay } from '../data/teamPlay.ts'

interface TeamOnMap {
  readonly key: string
  readonly data: TeamMapScout
  /** 'all' or a roster, see `TeamPlay`. */
  readonly play: Readonly<Record<string, Positions>>
}

/** One team's data on one map. Null `loaded` while it loads, or when no team is picked. */
export function useTeamScout(teamId: string | null, mapId: string): { readonly loaded: TeamOnMap | null; readonly failed: boolean } {
  const [loaded, setLoaded] = useState<TeamOnMap | null>(null)
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const key = `${teamId}-${mapId}`

  useEffect(() => {
    if (teamId === null) return
    let current = true
    Promise.all([loadScout(teamId), loadTeamPlay(mapId)]).then(
      ([scout, play]) => current && setLoaded({ key, data: scout.maps[mapId]!, play: play[teamId]! }),
      () => current && setFailedKey(key),
    )
    return () => {
      current = false
    }
  }, [teamId, mapId, key])

  return { loaded: loaded?.key === key ? loaded : null, failed: failedKey === key }
}
