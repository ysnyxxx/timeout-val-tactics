import { useEffect, useRef } from 'react'
import { ArrowRight, Radar, Target, Timer } from 'lucide-react'

const STEPS = [
  { icon: Radar, title: 'Scout', text: 'Pick the team you play. See what they do most, with the numbers behind it.' },
  { icon: Target, title: 'Counter', text: 'Press "Counter this" on a habit. Test our answer on the map and change it.' },
  { icon: Timer, title: 'Call timeout', text: 'Your plan is ready. Pick what hurts, and read the call to the team in 60 seconds.' },
] as const

/** Shown on the first visit, and again from Help. */
export function Guide({ onClose }: { readonly onClose: () => void }) {
  const go = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    go.current?.focus()
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="guide" role="dialog" aria-modal="true" aria-label="How TIMEOUT works">
        <h2>Beat their habits in 3 steps</h2>
        <ol>
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title}>
              <span className="guide__icon"><Icon size={24} aria-hidden /></span>
              <h3>{i + 1}. {title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        <button ref={go} className="cta-auto" onClick={onClose}>Start scouting <ArrowRight size={15} /></button>
      </div>
    </div>
  )
}
