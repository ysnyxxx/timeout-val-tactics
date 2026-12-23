import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { ROUND_LENGTH, phaseAt, samplePlayers } from '../data/roster.ts'

export type PlaybackSpeed = 0.5 | 1

/**
 * Round playback state.
 *
 * Position is the only state; the roster is DERIVED from it by a pure
 * function, so pressing Play and dragging the scrubber to the same timestamp
 * produce byte-identical output. Playback runs off a wall-clock anchor rather
 * than accumulating per-frame deltas, so a dropped frame cannot make the
 * replay drift out of sync with the clock a coach is reading.
 */
export function useRoundTimeline() {
  const [t, setTRaw] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<PlaybackSpeed>(1)

  const frameRef = useRef<number | null>(null)
  const anchorRef = useRef<{ wall: number; at: number } | null>(null)

  const setT = useCallback((next: number) => {
    const clamped = Math.min(ROUND_LENGTH, Math.max(0, next))
    anchorRef.current = { wall: performance.now(), at: clamped }
    setTRaw(clamped)
  }, [])

  useEffect(() => {
    if (!playing) {
      anchorRef.current = null
      return
    }

    if (anchorRef.current === null) {
      anchorRef.current = { wall: performance.now(), at: t }
    }

    const tick = () => {
      const anchor = anchorRef.current
      if (anchor === null) return
      const elapsed = ((performance.now() - anchor.wall) / 1000) * speed
      const next = anchor.at + elapsed

      if (next >= ROUND_LENGTH) {
        setTRaw(ROUND_LENGTH)
        setPlaying(false)
        return
      }
      setTRaw(next)
      frameRef.current = requestAnimationFrame(tick)
    }

    frameRef.current = requestAnimationFrame(tick)
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    // `t` is deliberately omitted: it changes every frame, and re-subscribing
    // per frame would reset the anchor and stall playback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed])

  const togglePlay = useCallback(() => {
    if (playing) {
      setPlaying(false)
      return
    }
    // Replaying from the end restarts rather than sitting at the finish.
    if (t >= ROUND_LENGTH) setTRaw(0)
    anchorRef.current = null
    setPlaying(true)
  }, [playing, t])

  const cycleSpeed = useCallback(() => {
    setSpeed((prev) => {
      anchorRef.current = null
      return prev === 1 ? 0.5 : 1
    })
  }, [])

  const players = useMemo(() => samplePlayers(t), [t])
  const phase = useMemo(() => phaseAt(t), [t])

  return { t, setT, playing, togglePlay, speed, cycleSpeed, players, phase }
}
