import type { HeatCell } from '../../data/scout.ts'
import { toMap } from '../../data/tactics.ts'
import type { MapGeometry } from '../../data/maps/types.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'

/** Few to many, light to dark: red for the enemy, green for the user's own team. Only one shows at a time. */
export const HEAT_STOPS = {
  enemy: ['#ffe0cc', '#ff9a6b', '#e5391f', '#9c1010', '#4d0508'],
  own: ['#d4fbe4', '#63dba0', '#149a63', '#08603c', '#04331f'],
} as const
export type HeatColor = keyof typeof HEAT_STOPS
const SIZE = 250

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** Rounds per square, softened so nearby squares read as one area. 0 to 1. */
export function heatGrid(cells: readonly HeatCell[], geometry: MapGeometry, size = SIZE): Float32Array {
  const grid = new Float32Array(size * size)
  const k = size / MAP_SIZE
  // The spread is about one square, so an area is never drawn far from where players stood.
  const spread = 2.2 * geometry.unitsPerMeter * k
  const reach = Math.ceil(spread * 3)
  for (const { pos, rounds } of cells) {
    const p = toMap(geometry, pos)
    const cx = p.x * k
    const cy = p.y * k
    for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(size - 1, cy + reach); y++) {
      for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(size - 1, cx + reach); x++) {
        grid[y * size + x]! += rounds * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * spread * spread))
      }
    }
  }
  const most = grid.reduce((a, b) => Math.max(a, b), 0)
  return most === 0 ? grid : grid.map((v) => v / most)
}

/** The heat as a small picture; the browser smooths it when it is scaled up. */
export function heatImage(cells: readonly HeatCell[], geometry: MapGeometry, color: HeatColor): string | null {
  if (cells.length === 0) return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const context = canvas.getContext('2d')
  if (context === null) return null
  const stops = HEAT_STOPS[color].map(rgb)
  const image = context.createImageData(SIZE, SIZE)
  heatGrid(cells, geometry).forEach((v, i) => {
    if (v < 0.04) return
    // The square root keeps the smaller spots visible next to the biggest one.
    const s = Math.sqrt(v) * (stops.length - 1)
    const a = stops[Math.floor(s)]!
    const b = stops[Math.min(stops.length - 1, Math.floor(s) + 1)]!
    for (let c = 0; c < 3; c++) image.data[i * 4 + c] = a[c]! + (b[c]! - a[c]!) * (s % 1)
    image.data[i * 4 + 3] = 255 * Math.min(0.92, 0.25 + v * 2.2)
  })
  context.putImageData(image, 0, 0)
  return canvas.toDataURL()
}
