import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CircleQuestionMark } from 'lucide-react'

/** The row under a map: the marks in short, and a button for what all of them mean. */
export function MapStrip({ chips, children }: {
  readonly chips: ReactNode
  readonly children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const key = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (!key.current!.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Escape also drops what is picked on the map. The first press only closes this.
      event.stopImmediatePropagation()
      setOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <div className="map-strip">
      <div className="map-strip__chips">{chips}</div>
      <div ref={key}>
        <button aria-expanded={open} title="What the marks mean" onClick={() => setOpen(!open)}>
          <CircleQuestionMark size={14} aria-hidden /> Legend
        </button>
        {open && (
          <section className="map-strip__more" aria-label="What the marks mean">
            <h3 className="panel__title">What the marks mean</h3>
            <div className="tac-legend">{children}</div>
          </section>
        )}
      </div>
    </div>
  )
}
