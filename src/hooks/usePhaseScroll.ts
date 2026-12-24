import { useCallback, useLayoutEffect, useRef } from 'react'
import type { UIEvent } from 'react'

/** Which of the sections is being read; `tops` are their distances from the top of the list. */
export function sectionAt(tops: readonly number[], scrollTop: number, height: number, total: number): number {
  // The reading line moves down as the list scrolls, so the last sections get their turn too.
  const line = scrollTop + height * Math.min(1, scrollTop / Math.max(1, total - height))
  return Math.max(0, tops.findLastIndex((top) => top <= line))
}

/**
 * Follows a scrolling list of `[data-phase]` sections. The position is kept per
 * `list`, so it is the same after a detail page was open. A null `list` means
 * the element shows something else.
 */
export function usePhaseScroll<T extends string>(list: string | null, onPhase: (phase: T | null) => void) {
  const ref = useRef<HTMLDivElement | null>(null)
  const kept = useRef<{ list: string; top: number } | null>(null)
  useLayoutEffect(() => {
    if (ref.current === null || list === null) return
    if (kept.current?.list === list) ref.current.scrollTop = kept.current.top
    else {
      kept.current = { list, top: 0 }
      ref.current.scrollTop = 0
    }
  }, [list])

  const onScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    const box = event.currentTarget
    if (list === null || kept.current === null || kept.current.top === box.scrollTop) return
    kept.current = { list, top: box.scrollTop }
    const sections = [...box.querySelectorAll<HTMLElement>('li[data-phase]')]
    if (sections.length === 0) return
    const start = box.getBoundingClientRect().top - box.scrollTop
    const tops = sections.map((s) => s.getBoundingClientRect().top - start)
    const at = sectionAt(tops, box.scrollTop, box.clientHeight, box.scrollHeight)
    onPhase(box.scrollTop < 4 ? null : (sections[at]!.dataset.phase as T))
  }, [list, onPhase])

  /** Scrolls to where `phase` is the section being read. */
  const scrollTo = useCallback((phase: T) => {
    const box = ref.current
    const section = box?.querySelector<HTMLElement>(`li[data-phase='${phase}']`)
    if (!box || !section) return
    const top = section.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
    box.scrollTop = ((top + 8) * (box.scrollHeight - box.clientHeight)) / box.scrollHeight
  }, [])
  return { ref, onScroll, scrollTo }
}
