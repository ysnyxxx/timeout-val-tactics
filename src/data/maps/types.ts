/** One map's drawing and walls. Paths and walls are in source SVG units. */
export interface MapGeometry {
  /** Source SVG units -> the app's 1000x1000 map space. */
  readonly scale: number
  readonly offset: { readonly x: number; readonly y: number }
  /** Map units per in-game metre. */
  readonly unitsPerMeter: number
  /** [a, b, c, d, e, f]: GRID x, y in cm -> (a*x + b*y + c, d*x + e*y + f). */
  readonly gridToMap: readonly number[]
  readonly floor: string
  readonly sites: readonly string[]
  readonly lines: string
  readonly thinLines: string
  readonly circles: readonly (readonly number[])[]
  readonly walls: readonly (readonly number[])[]
}
