import { useCallback, useState } from 'react'

/** State that is still there after a reload. A browser that blocks storage just forgets it. */
export function useStored<T>(key: string, start: T, fits: (value: unknown) => value is T): readonly [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const text = localStorage.getItem(key)
      const saved: unknown = text === null ? null : JSON.parse(text)
      return fits(saved) ? saved : start
    } catch {
      return start
    }
  })
  const save = useCallback((next: T) => {
    setValue(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Private windows can refuse. The plan still works until the page closes.
    }
  }, [key])
  return [value, save]
}
