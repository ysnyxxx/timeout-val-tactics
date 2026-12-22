import { useCallback, useEffect, useRef, useState } from 'react'

import type { Vec2 } from '../types/tactics.ts'

export interface Viewport {
  readonly scale: number
  readonly tx: number
  readonly ty: number
}

const DEFAULT_VIEWPORT: Viewport = { scale: 1, tx: 0, ty: 0 }
const MIN_SCALE = 0.6
const MAX_SCALE = 4

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

/**
 * Zoom / pan state for the sandbox SVG canvas.
 *
 * Supports the wheel, the +/-/Reset buttons, and Space+drag panning. Space is
 * tracked at the window level so the modifier survives the pointer leaving a
 * child element mid-drag.
 */
export function useViewport(size: number) {
  const [viewport, setViewport] = useState<Viewport>(DEFAULT_VIEWPORT)
  const [spaceHeld, setSpaceHeld] = useState(false)
  const panRef = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space') return
      const target = event.target as HTMLElement | null
      // Never hijack Space from a text field or a focused control.
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable === true) {
        return
      }
      setSpaceHeld(true)
    }
    function onKeyUp(event: KeyboardEvent) {
      if (event.code === 'Space') setSpaceHeld(false)
    }
    // Releasing Space while the tab is blurred would otherwise stick.
    function onBlur() {
      setSpaceHeld(false)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  const zoomBy = useCallback((factor: number) => {
    setViewport((prev) => {
      const next = clampScale(prev.scale * factor)
      if (next === prev.scale) return prev
      // Keep the canvas centre fixed while zooming.
      const centre = size / 2
      const ratio = next / prev.scale
      return {
        scale: next,
        tx: centre - (centre - prev.tx) * ratio,
        ty: centre - (centre - prev.ty) * ratio,
      }
    })
  }, [size])

  const zoomIn = useCallback(() => zoomBy(1.25), [zoomBy])
  const zoomOut = useCallback(() => zoomBy(1 / 1.25), [zoomBy])
  const reset = useCallback(() => setViewport(DEFAULT_VIEWPORT), [])

  /** Focus a map-space point, used by the site filter and weak-spot jumps. */
  const focusOn = useCallback(
    (point: Vec2, scale: number) => {
      const next = clampScale(scale)
      setViewport({
        scale: next,
        tx: size / 2 - point.x * next,
        ty: size / 2 - point.y * next,
      })
    },
    [size],
  )

  const onWheel = useCallback(
    (event: React.WheelEvent<SVGSVGElement>) => {
      event.preventDefault()
      zoomBy(event.deltaY < 0 ? 1.12 : 1 / 1.12)
    },
    [zoomBy],
  )

  const beginPan = useCallback(
    (clientX: number, clientY: number) => {
      panRef.current = { x: clientX, y: clientY, tx: viewport.tx, ty: viewport.ty }
    },
    [viewport.tx, viewport.ty],
  )

  const movePan = useCallback((clientX: number, clientY: number) => {
    const start = panRef.current
    if (start === null) return
    setViewport((prev) => ({
      scale: prev.scale,
      tx: start.tx + (clientX - start.x),
      ty: start.ty + (clientY - start.y),
    }))
  }, [])

  const endPan = useCallback(() => {
    panRef.current = null
  }, [])

  return {
    viewport,
    spaceHeld,
    zoomIn,
    zoomOut,
    reset,
    focusOn,
    onWheel,
    beginPan,
    movePan,
    endPan,
  }
}
