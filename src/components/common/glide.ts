import { isCalm, MOVE_MS } from './useLeaving.ts'

const slow = (t: number) => 1 - (1 - t) ** 3

/**
 * Scrolls the panel around `element` until it is in sight: at the top, or only
 * as far as needed. The way is measured again on every frame, because rows above
 * may be opening or closing at the same time. Returns a function that stops it.
 */
export function glide(element: HTMLElement, to: 'top' | 'near'): () => void {
  const panel = element.closest<HTMLElement>('.panel__body')
  if (panel === null) return () => undefined
  // On a phone the page scrolls, not the panel. Then leave it, or the map would jump away.
  if (getComputedStyle(panel.parentElement!).overflowY === 'visible' || panel.scrollHeight <= panel.clientHeight) return () => undefined
  const left = () => {
    const [box, view] = [element.getBoundingClientRect(), panel.getBoundingClientRect()]
    const margin = parseFloat(getComputedStyle(element).scrollMarginTop)
    const above = box.top - view.top - margin
    if (to === 'top' || above < 0) return above
    return Math.min(above, Math.max(0, box.bottom - view.bottom + 8))
  }
  let start: number | null = null
  const total = isCalm() ? 0 : MOVE_MS + 60
  let done = 0
  let frame = 0
  const step = (now: number) => {
    // The first frame can come late, after the new rows are drawn. The clock starts there.
    start ??= now
    const t = total === 0 ? 1 : Math.min(1, (now - start) / total)
    const next = slow(t)
    // The share of what is still left that belongs to this frame.
    panel.scrollTop += left() * (next >= 1 ? 1 : (next - done) / (1 - done))
    done = next
    if (t < 1) frame = requestAnimationFrame(step)
    else stop()
  }
  frame = requestAnimationFrame(step)
  const stop = () => {
    cancelAnimationFrame(frame)
    panel.removeEventListener('wheel', stop)
    panel.removeEventListener('pointerdown', stop)
  }
  // Never fight with the person's own scrolling.
  panel.addEventListener('wheel', stop, { passive: true })
  panel.addEventListener('pointerdown', stop)
  return stop
}
