import { useCallback, useEffect, useRef } from 'react'

/**
 * Coalesce rapid calls onto one `requestAnimationFrame` tick.
 *
 * Dragging a smoke fires pointermove far faster than we can usefully re-run a
 * 150-ray sightline sweep, so the raycast update is throttled to one run per
 * animation frame. The LAST payload of a frame wins, which is exactly the
 * semantics a drag wants.
 */
export function useRafThrottle<T>(callback: (payload: T) => void): (payload: T) => void {
  const frameRef = useRef<number | null>(null)
  const payloadRef = useRef<T | null>(null)
  const callbackRef = useRef(callback)

  // Keep the latest callback without re-creating the throttled function.
  useEffect(() => {
    callbackRef.current = callback
  }, [callback])

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
  }, [])

  return useCallback((payload: T) => {
    payloadRef.current = payload
    if (frameRef.current !== null) return

    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null
      const next = payloadRef.current
      payloadRef.current = null
      if (next !== null) callbackRef.current(next)
    })
  }, [])
}
