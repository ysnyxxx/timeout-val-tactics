import { placeNote } from '../../data/callouts.ts'
import type { MapTactics, TacticPlace } from '../../data/tactics.ts'
import { abilityName, agentName, markerTime } from '../../data/tactics.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'

const MOST = 3

interface PlaceHintProps {
  readonly map: MapTactics
  readonly side: Side
  readonly place: TacticPlace
  /** Where the dot is, in pixels from the corner of the map panel. */
  readonly at: Vec2
  /** Size of the map panel, to open towards its middle. */
  readonly within: { readonly width: number; readonly height: number }
}

/** What to know about a place, shown while its dot is pointed at. */
export function PlaceHint({ map, side, place, at, within }: PlaceHintProps) {
  const note = placeNote(map.id, place.name)
  const top = map.spots
    .filter((t) => t.side === side && t.place === place.name)
    .sort((a, b) => b.n - a.n)
    .slice(0, MOST)
  return (
    <div
      className="tac-hint" role="tooltip"
      style={{
        ...(at.x > within.width / 2 ? { right: within.width - at.x + 14 } : { left: at.x + 14 }),
        ...(at.y > within.height / 2 ? { bottom: within.height - at.y + 14 } : { top: at.y + 14 }),
      }}
    >
      <strong>{place.name}</strong>
      {note !== null && <p>{note}</p>}
      {top.length === 0 ? (
        <p>No common pro skill here on {side}.</p>
      ) : (
        <>
          <p>Pros use here on {side}:</p>
          <ul>
            {top.map((t) => {
              const time = markerTime(t, null)
              return (
                <li key={t.id}>
                  <AgentPortrait agent={t.agent} size={24} />
                  <AbilityIcon ability={t.ability} size={22} />
                  <span>{agentName(t.agent)} {abilityName(t.ability)}</span>
                  <b>{time}{time?.startsWith('+') && <small>after plant</small>}</b>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
