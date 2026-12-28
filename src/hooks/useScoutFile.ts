import { useEffect, useState } from 'react'

import type { TeamScout } from '../data/scout.ts'
import { loadScout } from '../data/scout.ts'

/** All maps of one team, or null while it loads or when it can't. */
export function useScoutFile(id: string | null): TeamScout | null {
  const [file, setFile] = useState<TeamScout | null>(null)
  useEffect(() => {
    if (id === null) return
    let current = true
    loadScout(id).then((loaded) => current && setFile(loaded), () => {})
    return () => {
      current = false
    }
  }, [id])
  // The last team's file stays until the new one is in.
  return file !== null && file.id === id ? file : null
}
