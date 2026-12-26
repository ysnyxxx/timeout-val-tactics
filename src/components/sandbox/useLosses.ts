import { useEffect, useEffectEvent, useState } from 'react'

import type { Loss, LossesFile, Match } from '../../data/losses.ts'
import { loadLoss, loadLosses, loadMatches, sideOf } from '../../data/losses.ts'
import type { MapTactics } from '../../data/tactics.ts'
import type { Side } from '../../types/tactics.ts'

export interface Losses {
  readonly file: LossesFile | null
  readonly matches: readonly Match[] | null
  readonly match: Match | null
  /** The picked match with its counts, once it is read. */
  readonly loss: Loss | null
  /** Share of the match that is read, 0 to 1. */
  readonly share: number
  readonly failed: boolean
  readonly retry: () => void
  readonly teamId: string
  readonly pickTeam: (id: string, mapId: string) => Match | null
  readonly pick: (match: Match | null) => void
}

/** The lost matches layer. Nothing is loaded while it is off. `onSide` gets the side of the first lost round, which opens with the match. */
export function useLosses(on: boolean, map: MapTactics | null, mapId: string, onSide: (side: Side) => void): Losses {
  const [data, setData] = useState<{ readonly file: LossesFile; readonly matches: readonly Match[] } | null>(null)
  const [teamId, setTeamId] = useState('79')
  const [picked, setPicked] = useState<Match | null>(null)
  const [loss, setLoss] = useState<Loss | null>(null)
  const [progress, setProgress] = useState<{ readonly id: string; readonly share: number } | null>(null)
  const [failed, setFailed] = useState(false)
  /** Goes up with each click on "Try again". */
  const [attempt, setAttempt] = useState(0)

  const wanted = on && data === null
  useEffect(() => {
    if (!wanted) return
    let current = true
    Promise.all([loadLosses(), loadMatches()]).then(
      ([file, matches]) => current && setData({ file, matches }),
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
  }, [wanted, attempt])

  const latestOn = (team: string, id: string) => data?.matches.find((m) => m.team === team && m.map === id) ?? null
  // A match belongs to its map, so another map shows its own latest one.
  const match = !on ? null : picked?.map === mapId && picked.team === teamId ? picked : latestOn(teamId, mapId)

  const ready = loss !== null && loss.id === match?.id ? loss : null
  const reading = ready === null && map?.id === match?.map ? match : null
  const onRead = useEffectEvent((read: Loss) => {
    setLoss(read)
    onSide(read.rounds.find((r) => !r.won)?.side ?? sideOf(data!.file, read))
  })
  useEffect(() => {
    if (reading === null || map === null) return
    let current = true
    loadLoss(reading, map, (share) => current && setProgress({ id: reading.id, share })).then(
      (read) => current && onRead(read),
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
  }, [reading, map, attempt])

  return {
    file: data?.file ?? null, matches: data?.matches ?? null, match, loss: ready,
    share: progress !== null && progress.id === match?.id ? progress.share : 0,
    failed, teamId,
    retry: () => {
      setFailed(false)
      setAttempt(attempt + 1)
    },
    pickTeam: (id, onMap) => {
      setTeamId(id)
      setFailed(false)
      const next = latestOn(id, onMap) ?? data?.matches.find((m) => m.team === id) ?? null
      setPicked(next)
      return next
    },
    pick: (next) => {
      setFailed(false)
      setPicked(next)
    },
  }
}
