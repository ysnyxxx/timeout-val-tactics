import { useEffect, useState } from 'react'

const GAP = 14
/** Bigger things on the map, like a drawn line, get their hint at the pointer instead of beside them. */
const SMALL = 90
const PHONE = 600
const HEIGHT = 230

interface Shown {
  readonly from: Element
  readonly text: string
  /** Left edge of the side panel, for a hint that must not cover the map. */
  readonly aside: number | null
  readonly box: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }
}

/**
 * Explains whatever has a `data-hint` while the pointer or the keyboard is on it.
 * With `data-hint-aside` it opens over the side panel, so marks on the map stay in view.
 */
export function Hints() {
  const [shown, setShown] = useState<Shown | null>(null)

  useEffect(() => {
    const show = (target: EventTarget | null, at: { x: number; y: number } | null) => {
      const from = target instanceof Element ? target.closest('[data-hint]') : null
      setShown((now) => {
        if (from === null) return null
        if (now?.from === from) return now
        const box = from.getBoundingClientRect()
        const small = at === null || from instanceof HTMLElement || Math.max(box.width, box.height) < SMALL
        const panel = from.hasAttribute('data-hint-aside') ? document.querySelector('.sandbox > aside:last-child') : null
        return { from, text: from.getAttribute('data-hint')!, aside: panel?.getBoundingClientRect().left ?? null, box: small ? box : { left: at.x, right: at.x, top: at.y, bottom: at.y } }
      })
    }
    // Not while something is dragged or drawn.
    const over = (event: PointerEvent) => event.buttons === 0 && show(event.target, { x: event.clientX, y: event.clientY })
    const focus = (event: FocusEvent) => event.target instanceof Element && event.target.matches(':focus-visible') && show(event.target, null)
    const hide = () => setShown(null)
    // With a finger there is no hover, so a tap shows the hint after the press.
    const tap = (event: PointerEvent) => event.pointerType !== 'mouse' && show(event.target, { x: event.clientX, y: event.clientY })
    document.addEventListener('pointerover', over)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', hide)
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('pointerup', tap)
    document.addEventListener('scroll', hide, true)
    document.documentElement.addEventListener('pointerleave', hide)
    return () => {
      document.removeEventListener('pointerover', over)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', hide)
      document.removeEventListener('pointerdown', hide, true)
      document.removeEventListener('pointerup', tap)
      document.removeEventListener('scroll', hide, true)
      document.documentElement.removeEventListener('pointerleave', hide)
    }
  }, [])

  if (shown === null) return null
  const { box, text, aside } = shown
  const [title, ...lines] = text.split('\n')
  const { innerWidth: w, innerHeight: h } = window
  // Opens towards the middle of the screen, and above or below on a phone.
  const low = box.top + box.bottom > h
  const side = box.left + box.right > w ? { right: w - box.left + GAP } : { left: box.right + GAP }
  const style = w < PHONE
    ? { left: 10, right: 10, ...(low ? { bottom: h - box.top + GAP } : { top: box.bottom + GAP }) }
    : aside !== null ? { left: aside + 8, top: Math.max(8, Math.min(box.top, h - HEIGHT)) }
    : { ...side, ...(low ? { bottom: Math.max(8, h - box.bottom) } : { top: Math.max(8, box.top) }) }
  return (
    <div className="tac-hint hint-box" role="tooltip" style={style}>
      <strong>{title}</strong>
      {lines.map((line) => <p key={line}>{line}</p>)}
    </div>
  )
}
