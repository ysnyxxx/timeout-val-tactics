import type { Side } from '../../types/tactics.ts'
import type { Match } from '../../data/losses.ts'
import { dayText, OWN_TEAMS } from '../../data/losses.ts'
import { mapName } from '../../data/teams.ts'
import { SideSwitch } from '../common/SideSwitch.tsx'

interface LossListProps {
  readonly matches: readonly Match[]
  readonly match: Match
  readonly onMatch: (match: Match) => void
  readonly side: Side
  readonly onSide: (side: Side) => void
  /** Only losses on this map, or null for all of them. */
  readonly mapId: string | null
  readonly onMap: (id: string | null) => void
}

/** Which lost map to look at. */
export function LossList({ matches, match, onMatch, side, onSide, mapId, onMap }: LossListProps) {
  const ofTeam = matches.filter((m) => m.team === match.team)
  const maps = [...new Set(ofTeam.map((m) => m.map))].sort()
  const shown = ofTeam.filter((m) => mapId === null || m.map === mapId)
  return (
    <aside className="panel">
      <div className="panel__body">
        <section className="panel__section">
          <h3 className="panel__title">Our team</h3>
          <div className="segmented loss-wide" role="group" aria-label="Our team">
            {OWN_TEAMS.map((t) => (
              <button
                key={t.id} aria-pressed={t.id === match.team}
                onClick={() => {
                  onMap(null)
                  onMatch(matches.find((m) => m.team === t.id)!)
                }}
              >
                {t.name}
              </button>
            ))}
          </div>
          <SideSwitch title="Our side" side={side} onSide={onSide} />
        </section>
        <section className="panel__section">
          <h3 className="panel__title">Lost maps ({shown.length})</h3>
          <select className="scout-select" aria-label="Map" value={mapId ?? ''} onChange={(event) => onMap(event.target.value === '' ? null : event.target.value)}>
            <option value="">All maps</option>
            {maps.map((id) => <option key={id} value={id}>{mapName(id)} ({ofTeam.filter((m) => m.map === id).length})</option>)}
          </select>
          <ol className="loss-list">
            {shown.map((m) => (
              <li key={m.id}>
                <button aria-pressed={m.id === match.id} onClick={() => onMatch(m)}>
                  <strong>{m.against.name}</strong>
                  <b>{m.score[0]}-{m.score[1]}</b>
                  <span>{mapName(m.map)}</span>
                  <span>{dayText(m.date)}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </aside>
  )
}
