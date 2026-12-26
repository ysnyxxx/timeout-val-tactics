import { useSyncExternalStore } from 'react'

import { TEAM_LOGOS } from '../../data/teamBadge.ts'

const files = import.meta.glob<string>('../../assets/teams/*.webp', { eager: true, query: '?url', import: 'default' })

/** The picture of a team's real logo, or null when the app has none. */
export function teamLogo(name: string): string | null {
  const id = TEAM_LOGOS[name]
  return id === undefined ? null : (files[`../../assets/teams/${id}.webp`] ?? null)
}

const KEY = 'timeout-logos'
// Off at the start: the teams have not given permission to show their logos.
let on = false
try {
  on = localStorage.getItem(KEY) === 'on'
} catch {
  /* Not saved, so the drawn badges show. */
}
const listeners = new Set<() => void>()

function setLogos(next: boolean) {
  on = next
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off')
  } catch {
    /* Not saved. */
  }
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Whether teams show their real logo. One switch for every badge on every screen, kept in this browser. */
export const useLogos = () => [useSyncExternalStore(subscribe, () => on), setLogos] as const

export const LOGOS_ABOUT = 'Real team logos. Keep them off in a video, or anywhere you may not show logos. Off shows our own drawn badges.'
