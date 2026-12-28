import { useEffect, useState } from 'react'

const GROW_MS = 1300

/** Goes from 0 to 1 once per `run`: how much of the smoke is there. */
export function useGrow(run: string): number {
  const [grown, setGrown] = useState(1)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const began = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - began) / GROW_MS)
      // Wait a moment, so the open view is seen first.
      const x = Math.max(0, (t - 0.25) / 0.75)
      setGrown(1 - (1 - x) ** 3)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [run])
  return grown
}
