/** Every map the app has a drawing of, also those without pro tactics. */
import type { MapAreas } from './mapAreas.ts'
import type { MapGeometry } from './maps/types.ts'
import type { MapTactics } from './tactics.ts'
import { makeMapTactics, TACTIC_MAPS } from './tactics.ts'
import { mapName } from './teams.ts'

const DRAWINGS: Readonly<Record<string, () => Promise<MapGeometry>>> = {
  abyss: async () => (await import('./maps/abyssGeometry.ts')).ABYSS_GEOMETRY,
  ascent: async () => (await import('./maps/ascentGeometry.ts')).ASCENT_GEOMETRY,
  bind: async () => (await import('./maps/bindGeometry.ts')).BIND_GEOMETRY,
  corrode: async () => (await import('./maps/corrodeGeometry.ts')).CORRODE_GEOMETRY,
  fracture: async () => (await import('./maps/fractureGeometry.ts')).FRACTURE_GEOMETRY,
  haven: async () => (await import('./maps/havenGeometry.ts')).HAVEN_GEOMETRY,
  icebox: async () => (await import('./maps/iceboxGeometry.ts')).ICEBOX_GEOMETRY,
  lotus: async () => (await import('./maps/lotusGeometry.ts')).LOTUS_GEOMETRY,
  pearl: async () => (await import('./maps/pearlGeometry.ts')).PEARL_GEOMETRY,
  split: async () => (await import('./maps/splitGeometry.ts')).SPLIT_GEOMETRY,
  summit: async () => (await import('./maps/summitGeometry.ts')).SUMMIT_GEOMETRY,
  sunset: async () => (await import('./maps/sunsetGeometry.ts')).SUNSET_GEOMETRY,
}

/** Areas of the maps that come without pro tactics. */
const AREAS: Readonly<Record<string, () => Promise<MapAreas>>> = {
  fracture: async () => (await import('./maps/areas/fracture.json')).default,
  icebox: async () => (await import('./maps/areas/icebox.json')).default,
  pearl: async () => (await import('./maps/areas/pearl.json')).default,
  split: async () => (await import('./maps/areas/split.json')).default,
  summit: async () => (await import('./maps/areas/summit.json')).default,
}

export const MAP_IDS: readonly string[] = Object.keys(DRAWINGS)

export const loadDrawing = (id: string): Promise<MapGeometry> => DRAWINGS[id]!()

/** One map with its places. Maps without pro tactics come with an empty list of them. */
export async function loadMap(id: string): Promise<MapTactics> {
  const known = TACTIC_MAPS.find((m) => m.id === id)?.load
  if (known !== undefined && known !== null) return known()
  const [geometry, places, areas] = await Promise.all([loadDrawing(id), import('./maps/places.json'), AREAS[id]!()])
  return makeMapTactics(
    id, mapName(id),
    { source: { rounds: 0, matches: 0, events: [] }, places: (places.default as Readonly<Record<string, Parameters<typeof makeMapTactics>[2]['places']>>)[id]!, baselines: {}, spots: [] },
    geometry, areas, { maps: 0, lineups: [], positions: { attack: {}, defense: {} } },
  )
}
