import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp, Layers } from 'lucide-react'

export interface Layer {
  readonly name: string
  readonly icon: ReactNode
  readonly on: boolean
  readonly onChange: (on: boolean) => void
  /** What it shows, for the hint. */
  readonly about: string
  readonly disabled?: boolean
}

/** What the map shows: one button until it is opened, like the drawing tools. */
export function LayerMenu({ layers }: { readonly layers: readonly Layer[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="tac-layers__open" data-guide="show" aria-expanded={open} title={open ? 'Close' : 'Choose what the map shows'} onClick={() => setOpen(!open)}>
        <Layers size={15} /> Show {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>
      {open && (
        <div className="tac-layers" role="group" aria-label="What the map shows">
          {layers.map(({ name, icon, on, onChange, about, disabled = false }) => (
            <button
              key={name} role="switch" aria-checked={on && !disabled} disabled={disabled}
              data-hint={`${name}\n${about}`} onClick={() => onChange(!on)}
            >
              {icon} <span>{name}</span> <i aria-hidden /> <em>{on && !disabled ? 'On' : 'Off'}</em>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
