import { useState } from 'react'

const KEY = 'timeout-hints'

/** Text for a `data-hint` attribute. The first line is the title. */
export const hint = (title: string, ...lines: readonly (string | false | null | undefined)[]) =>
  [title, ...lines.filter((line) => typeof line === 'string' && line !== '')].join('\n')

/** Whether hints show on hover. Kept in this browser, for every screen. */
export function useHints(): readonly [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== 'off'
    } catch {
      return true
    }
  })
  return [on, (next) => {
    setOn(next)
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off')
    } catch {
      /* Not saved. */
    }
  }]
}
