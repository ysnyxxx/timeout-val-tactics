import { useEffect, useState } from 'react'

import { loadDrawing, MAP_IDS } from '../data/allMaps.ts'
import type { MapGeometry } from '../data/maps/types.ts'

type Drawings = Readonly<Record<string, MapGeometry>>

/** The drawings of all maps, filled in one by one as they load. */
export function useDrawings(): Drawings {
  const [drawings, setDrawings] = useState<Drawings>({})
  useEffect(() => {
    let current = true
    for (const id of MAP_IDS) {
      // A picture that doesn't load leaves an empty tile; the name still works.
      loadDrawing(id).then((drawing) => current && setDrawings((all) => ({ ...all, [id]: drawing })), () => {})
    }
    return () => {
      current = false
    }
  }, [])
  return drawings
}
