import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'

/** As long as the CSS animations of `.fold` and `.fade`. */
export const MOVE_MS = 260

/** People can ask their computer for less motion. Everything then changes at once. */
export const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Keeps what was shown on the screen for a moment after it closes, so it can move out. */
export function useLeaving(open: boolean, children: ReactNode): { readonly shown: ReactNode; readonly leaving: boolean } {
  const [kept, setKept] = useState(children)
  const [here, setHere] = useState(open)
  if (open && kept !== children) setKept(children)
  if (open && !here) setHere(true)
  useEffect(() => {
    if (open || !here) return
    const timer = setTimeout(() => setHere(false), isCalm() ? 0 : MOVE_MS)
    return () => clearTimeout(timer)
  }, [open, here])
  return { shown: open ? children : here ? kept : null, leaving: !open }
}
