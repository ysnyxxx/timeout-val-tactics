/**
 * Which part of a map belongs to which named place.
 *
 * `maps/areas/<map>.json` is built by `scripts/build_map_areas.py`: every spot
 * belongs to the place with the shortest walk to it. The game gives no edges for
 * its places, so the borders are an estimate. The scripts that count places read
 * the same files, so a percentage always covers the area drawn on the map.
 */
import type { Vec2 } from '../types/tactics.ts'
import type { MapGeometry } from './maps/types.ts'

export interface MapAreas {
  readonly names: readonly string[]
  /** For each strip one drawing unit high: how many in a row are the same, then a place and its width in turns. */
  readonly rows: readonly (readonly number[])[]
  /** The lines between places, as one path in drawing units. */
  readonly borders: string
}

/** The place at a point in map space. */
export function placeAt(areas: MapAreas, { offset, scale }: Pick<MapGeometry, 'offset' | 'scale'>, at: Vec2): string {
  let y = Math.max(0, Math.floor((at.y - offset.y) / scale))
  const row = areas.rows.find(([same]) => (y -= same!) < 0) ?? areas.rows.at(-1)!
  let x = Math.max(0, Math.floor((at.x - offset.x) / scale))
  let place = row[1]!
  for (let i = 1; i < row.length && x >= 0; i += 2) {
    place = row[i]!
    x -= row[i + 1]!
  }
  return areas.names[place]!
}
