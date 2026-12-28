import { useCallback, useEffect, useRef, useState } from 'react'

export const TIMEOUT_SECONDS = 60

/** Countdown phase. Always paired with a text label in the UI - never colour alone. */
export type TimerPhase = 'calm' | 'urgent' | 'critical' | 'ended'

export function phaseForRemaining(remaining: number): TimerPhase {
  if (remaining <= 0) return 'ended'
  if (remaining <= 10) return 'critical'
  if (remaining <= 20) return 'urgent'
  return 'calm'
}

/**
 * The 60-second tactical timeout clock.
 *
 * Driven by `requestAnimationFrame` against a wall-clock deadline rather than
 * by `setInterval` tick-counting, so a stalled frame cannot silently steal
 * seconds from a coach relying on this number.
 *
 * `remainingRef` mirrors the state so the animation effect never needs
 * `remaining` as a dependency - otherwise it would tear down and re-subscribe
 * on every single frame.
 */
export function useTimeoutClock(active: boolean) {
  const [remaining, setRemaining] = useState(TIMEOUT_SECONDS)
  const [paused, setPaused] = useState(false)
  const remainingRef = useRef(TIMEOUT_SECONDS)
  const deadlineRef = useRef<number | null>(null)

  useEffect(() => {
    if (!active || paused) return

    // Anchor (or re-anchor after a pause) from whatever is actually left.
    if (deadlineRef.current === null) {
      deadlineRef.current = performance.now() + remainingRef.current * 1000
    }

    let frame = 0
    const tick = () => {
      const deadline = deadlineRef.current
      if (deadline === null) return
      const left = Math.max(0, (deadline - performance.now()) / 1000)
      remainingRef.current = left
      setRemaining(left)
      if (left > 0) frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active, paused])

  const reset = useCallback(() => {
    deadlineRef.current = performance.now() + TIMEOUT_SECONDS * 1000
    remainingRef.current = TIMEOUT_SECONDS
    setRemaining(TIMEOUT_SECONDS)
    setPaused(false)
  }, [])

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      // Dropping the deadline forces the effect to re-anchor on resume.
      deadlineRef.current = null
      return !prev
    })
  }, [])

  // Spacebar pause/resume while Timeout mode is on screen.
  useEffect(() => {
    if (!active) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space') return
      const target = event.target as HTMLElement | null
      const tag = target?.tagName
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'BUTTON' ||
        target?.isContentEditable === true
      ) {
        return
      }
      event.preventDefault()
      togglePause()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, togglePause])

  return {
    remaining,
    paused,
    phase: phaseForRemaining(remaining),
    ended: remaining <= 0,
    togglePause,
    reset,
  }
}
