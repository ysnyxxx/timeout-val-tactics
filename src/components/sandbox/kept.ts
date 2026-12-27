import { useSyncExternalStore } from 'react'

/**
 * Values kept until the page closes, one for each id. They live outside the
 * panels, so an AI answer also arrives while another tab is open.
 */
export function makeKept<T>(start: T) {
  const values = new Map<string, T>()
  const watchers = new Set<() => void>()
  const watch = (changed: () => void) => {
    watchers.add(changed)
    return () => void watchers.delete(changed)
  }
  return {
    use: (id: string) => useSyncExternalStore(watch, () => values.get(id) ?? start),
    get: (id: string) => values.get(id) ?? start,
    set(id: string, value: T) {
      values.set(id, value)
      for (const changed of watchers) changed()
    },
  }
}
