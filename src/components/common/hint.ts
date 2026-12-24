import { useState } from 'react'

/** Text for a `data-hint` attribute. The first line is the title. */
export const hint = (title: string, ...lines: readonly (string | false | null | undefined)[]) =>
  [title, ...lines.filter((line) => typeof line === 'string' && line !== '')].join('\n')

/** A switch that starts on. Kept in this browser, for every screen. */
function useKept(key: string): readonly [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'off'
    } catch {
      return true
    }
  })
  return [on, (next) => {
    setOn(next)
    try {
      localStorage.setItem(key, next ? 'on' : 'off')
    } catch {
      /* Not saved. */
    }
  }]
}

/** Whether hints show on hover. */
export const useHints = () => useKept('timeout-hints')

/** Whether maps show where each place ends. */
export const useBorders = () => useKept('timeout-borders')

export const BORDERS_ABOUT =
  'Dashed lines show where one place ends and the next begins. The game does not give these lines, so they are our estimate: each spot belongs to the place you can walk to fastest.'
