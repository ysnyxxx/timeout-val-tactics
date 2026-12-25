import type { ReactNode } from 'react'
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react'

/** Shows the rest of a list. `open` when the same button also closes it again; left out when it opens another page. */
export function MoreButton({ open, onClick, children }: {
  readonly open?: boolean
  readonly onClick: () => void
  readonly children: ReactNode
}) {
  const Arrow = open === undefined ? ChevronRight : open ? ChevronUp : ChevronDown
  return (
    <button className="more" aria-expanded={open} onClick={onClick}>
      {children} <Arrow size={15} aria-hidden />
    </button>
  )
}
