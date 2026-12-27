import type { ReactNode } from 'react'
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react'

import { isCalm, useLeaving } from '../common/useLeaving.ts'
import { boxOnScreen, placeCard } from './place.ts'
import type { Box } from './place.ts'
import type { GuideStep } from './steps.ts'

interface GuideProps {
  readonly steps: readonly GuideStep[]
  /** The step that is open, or null when the guide is closed. */
  readonly step: number | null
  readonly onStep: (step: number | null) => void
}

/** How fast the light and the card glide to the next part. Smaller is faster. */
const GLIDE_MS = 95
/** A new screen may still be loading. After this long the card goes on without the part. */
const WAIT_MS = 4000

/** Things above the part can still open and push it away, so it is scrolled to once more after this long. */
const SETTLE_MS = 600

/** Walks a new user through the app, one lit-up part at a time. */
export function Guide({ steps, step, onStep }: GuideProps) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (step === null) return
    // The screen below listens to keys too, such as Delete for the picked mark.
    event.stopImmediatePropagation()
    if (event.key === 'Escape') onStep(null)
    if (event.key === 'ArrowRight' && step < steps.length - 1) onStep(step + 1)
    if (event.key === 'ArrowLeft' && step > 0) onStep(step - 1)
  })
  // A layout effect runs before the effects of the screens, so this listener is always first in line.
  useLayoutEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [])

  return createPortal(
    <Leave open={step !== null}>{step !== null && <Player steps={steps} step={step} onStep={onStep} />}</Leave>,
    document.body,
  )
}

function Leave({ open, children }: { readonly open: boolean; readonly children: ReactNode }) {
  const { shown, leaving } = useLeaving(open, children)
  return shown !== null && <div className="guide" data-leaving={leaving} inert={leaving}>{shown}</div>
}

function Player({ steps, step, onStep }: GuideProps & { readonly step: number }) {
  const isLast = step === steps.length - 1
  const card = useRef<HTMLDivElement>(null)
  const light = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  /** Where the light and the card are now: x, y, width, height, card x, card y. */
  const now = useRef<number[] | null>(null)
  const lit = useRef<Box | null>(null)
  const { at, around, title, text } = steps[step]!

  useEffect(() => {
    const before = document.activeElement
    // The page can take focus again only after it is no longer inert.
    return () => {
      requestAnimationFrame(() => before instanceof HTMLElement && before.isConnected && before.focus({ preventScroll: true }))
    }
  }, [])

  useEffect(() => {
    // Back is gone on the first step, and the focus with it. A card that isn't in place yet can't take it.
    if (now.current !== null && !card.current!.contains(document.activeElement)) next.current?.focus()
  }, [step])

  // Measured on every frame, because the part can still load, scroll or change size.
  // A layout effect stops it before the card is gone from the page.
  useLayoutEffect(() => {
    let part: Element | null = null
    let began: number | null = null
    /** When to scroll to the part again. */
    let again = Infinity
    let last = 0
    let frame = requestAnimationFrame(function draw(time) {
      frame = requestAnimationFrame(draw)
      began ??= time
      const screen = { w: window.innerWidth, h: window.innerHeight }
      if (at === undefined) lit.current = null
      else {
        const found = part?.isConnected === true && part.getAttribute('data-guide') === at ? part
          : (document.querySelector(`[data-guide="${at}"]`) ?? document.querySelector(`[data-guide="${around}"]`))
        if (found !== part || time > again) {
          again = found === part ? Infinity : time + SETTLE_MS
          part = found
          part?.scrollIntoView({ block: 'nearest', behavior: isCalm() ? 'auto' : 'smooth' })
        }
        if (part !== null) lit.current = boxOnScreen(part.getBoundingClientRect(), screen)
        else if (time - began > WAIT_MS) lit.current = null
      }
      const size = { w: card.current!.offsetWidth, h: card.current!.offsetHeight }
      const box = lit.current ?? { x: screen.w / 2, y: screen.h / 2, w: 0, h: 0 }
      const place = placeCard(lit.current, size, screen)
      const goal = [box.x, box.y, box.w, box.h, place.x, place.y].map(Math.round)
      const share = isCalm() ? 1 : 1 - Math.exp(-Math.min(50, time - (last || time)) / GLIDE_MS)
      last = time
      const first = now.current === null
      const from = now.current ?? goal
      now.current = goal.map((to, i) => (Math.abs(to - from[i]!) < 0.4 ? to : from[i]! + (to - from[i]!) * share))
      const [x, y, w, h, cardX, cardY] = now.current
      Object.assign(light.current!.style, { transform: `translate(${x}px, ${y}px)`, width: `${w}px`, height: `${h}px` })
      light.current!.dataset.on = String(lit.current !== null)
      card.current!.style.transform = `translate(${cardX}px, ${cardY}px)`
      if (first) {
        card.current!.style.visibility = 'visible'
        next.current?.focus()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [at, around])

  return (
    <>
      <div className="guide__light" ref={light}><i /></div>
      <div className="guide__card" ref={card} role="dialog" aria-modal="true" aria-label="How to use TIMEOUT">
        <div className="guide__box">
          <div className="guide__bar"><i style={{ transform: `scaleX(${(step + 1) / steps.length})` }} /></div>
          <button className="guide__close" onClick={() => onStep(null)} aria-label="Close the guide" title="Close the guide"><X size={15} /></button>
          <div aria-live="polite">
            <div className="guide__words" key={step}>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
          </div>
          <div className="guide__foot">
            <span>{step + 1} of {steps.length}</span>
            {step === 0
              ? <button onClick={() => onStep(null)}>Skip</button>
              : <button onClick={() => onStep(step - 1)}><ArrowLeft size={15} aria-hidden /> Back</button>}
            <button className="guide__next" ref={next} onClick={() => onStep(isLast ? null : step + 1)}>
              {step === 0 ? 'Start' : isLast ? 'Done' : 'Next'} {isLast ? <Check size={15} aria-hidden /> : <ArrowRight size={15} aria-hidden />}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
