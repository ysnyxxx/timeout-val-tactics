import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

import { TeamBadge } from '../common/TeamBadge.tsx'
import { RosterPicker } from './RosterPicker.tsx'
import type { Rival } from './useRival.ts'

/** Where on the map a marker was clicked, in pixels, and the size of the map. */
export interface InspectAt {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const WIDTH = 290
const GAP = 26
const EDGE = 8

/** Opens next to an enemy on the map, to pick which of the team's rosters to look at. */
export function InspectCard({ at, rival, mapName, onClose }: {
  readonly at: InspectAt
  readonly rival: Rival
  readonly mapName: string
  readonly onClose: () => void
}) {
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => card.current?.focus(), [])
  if (rival.team === null) return null
  const width = Math.min(WIDTH, at.width - 2 * EDGE)
  const left = Math.max(EDGE, Math.min(at.x - width / 2, at.width - width - EDGE))
  const below = at.y < at.height / 2
  return (
    <div
      ref={card} className={`tac-inspect${rival.mine ? ' tac-mine' : ''}`} role="dialog" aria-label={`Rosters of ${rival.team.name}`} tabIndex={-1}
      style={{ left, width, ...(below ? { top: at.y + GAP } : { bottom: at.height - at.y + GAP }), maxHeight: (below ? at.height - at.y : at.y) - GAP - EDGE }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onClose()
      }}
      onBlur={(event) => {
        if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget)) onClose()
      }}
    >
      <header>
        <span className="with-badge"><TeamBadge name={rival.team.name} /> <strong>{rival.team.name}</strong></span>
        <button aria-label="Close" onClick={onClose}><X size={14} /></button>
      </header>
      <p className="tac-dim">{rival.mine ? 'Pick one of our rosters' : 'Pick the enemy roster'} on {mapName}:</p>
      <RosterPicker rival={rival} mapName={mapName} />
    </div>
  )
}
