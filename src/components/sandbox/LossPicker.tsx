import { useState } from 'react'

import type { Match } from '../../data/losses.ts'
import { dayText, OWN_TEAMS } from '../../data/losses.ts'
import type { MapGeometry } from '../../data/maps/types.ts'
import { mapName } from '../../data/teams.ts'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { MapThumb } from './MapThumb.tsx'

interface LossPickerProps {
  /** Null while the list loads. */
  readonly matches: readonly Match[] | null
  readonly teamId: string
  readonly onTeam: (id: string) => void
  readonly matchId: string | null
  readonly onMatch: (match: Match) => void
  readonly mapId: string
  readonly drawings: Readonly<Record<string, MapGeometry>>
}

/** Which lost match lies on the map. */
export function LossPicker({ matches, teamId, onTeam, matchId, onMatch, mapId, drawings }: LossPickerProps) {
  const [thisMap, setThisMap] = useState(false)
  const ofTeam = matches?.filter((m) => m.team === teamId) ?? []
  const here = ofTeam.filter((m) => m.map === mapId)
  const shown = thisMap ? here : ofTeam
  return (
    <div className="loss-picker">
      <div className="segmented sbx-wide" role="group" aria-label="Which team lost">
        {OWN_TEAMS.map((t) => <button key={t.id} aria-pressed={t.id === teamId} onClick={() => onTeam(t.id)}><TeamBadge name={t.name} size={20} /> {t.name}</button>)}
      </div>
      {matches === null ? <p className="tac-dim">Loading matches</p> : (
        <>
          <div className="segmented sbx-wide" role="group" aria-label="Which maps">
            <button aria-pressed={!thisMap} onClick={() => setThisMap(false)}>All ({ofTeam.length})</button>
            <button aria-pressed={thisMap} onClick={() => setThisMap(true)}>{mapName(mapId)} ({here.length})</button>
          </div>
          {shown.length === 0 && <p className="tac-dim">No lost match on this map.</p>}
          <ol className="loss-list">
            {shown.map((m) => (
              <li key={m.id}>
                <button aria-pressed={m.id === matchId} onClick={() => onMatch(m)}>
                  <MapThumb drawing={drawings[m.map]} size={46} />
                  <span className="loss-list__text">
                    <span><TeamBadge name={m.against.name} size={20} /> <strong>{m.against.name}</strong> <b>{m.score[0]}-{m.score[1]}</b></span>
                    <span className="tac-dim">{mapName(m.map)}, {dayText(m.date)}</span>
                    <span className="loss-list__faces">{m.enemies.map((id) => <AgentPortrait key={id} agent={id} size={20} />)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}
