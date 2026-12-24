import type { Side } from '../../types/tactics.ts'
import { GameIcon } from './GameIcons.tsx'

const SIDES: readonly { readonly id: Side; readonly label: string }[] = [
  { id: 'attack', label: 'Attack' },
  { id: 'defense', label: 'Defense' },
]

/** Attack or defense. It sits in the sidebar, in the same way on every screen. */
export function SideSwitch({ title, side, onSide }: {
  readonly title: string
  readonly side: Side
  readonly onSide: (side: Side) => void
}) {
  return (
    <div className="side-switch">
      <h3 className="panel__title">{title}</h3>
      <div className="segmented" role="group" aria-label={title}>
        {SIDES.map(({ id, label }) => (
          <button key={id} aria-pressed={side === id} onClick={() => onSide(id)}>
            <GameIcon name={id} size={15} /> {label}
          </button>
        ))}
      </div>
    </div>
  )
}
