import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp, CircleQuestionMark } from 'lucide-react'

import { useMapKey } from './hint.ts'

/** What the marks on a map mean: one button until it is opened. */
export function MapKey({ now, children }: {
  /** What the numbers on the map are counted from. Always shown. */
  readonly now?: ReactNode
  readonly children: ReactNode
}) {
  const [open, setOpen] = useMapKey()
  return (
    <>
      <div className="map-key">
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          <CircleQuestionMark size={15} aria-hidden /> What the marks mean {open ? <ChevronDown size={14} aria-hidden /> : <ChevronUp size={14} aria-hidden />}
        </button>
        {now}
      </div>
      {open && <div className="tac-legend">{children}</div>}
    </>
  )
}
