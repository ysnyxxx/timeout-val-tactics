import { describe, expect, it } from 'vitest'

import {
  CALLOUT_SCRIPTS,
  MAP_CALLOUTS,
  MAP_GEOMETRY,
  MAP_SIZE,
  SAMPLE_OPERATORS,
  SAMPLE_TEAMS,
  SANDBOX_PRESETS,
  flipPoint,
  gridToMap,
} from '../sampleData.ts'
import type { Vec2 } from '../../types/tactics.ts'

/** Even-odd test against the floor drawing (Ascent's is straight lines only). */
function onFloor(point: Vec2): boolean {
  const x = (point.x - MAP_GEOMETRY.offset.x) / MAP_GEOMETRY.scale
  const y = (point.y - MAP_GEOMETRY.offset.y) / MAP_GEOMETRY.scale
  let inside = false
  let cx = 0
  let cy = 0
  let start: [number, number] = [0, 0]
  const edge = (nx: number, ny: number) => {
    if (cy > y !== ny > y && x < ((nx - cx) * (y - cy)) / (ny - cy) + cx) inside = !inside
    cx = nx
    cy = ny
  }
  for (const [, cmd, rest] of MAP_GEOMETRY.floor.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const n = (rest!.match(/-?[\d.]+/g) ?? []).map(Number)
    if (cmd === 'M') {
      cx = n[0]!
      cy = n[1]!
      start = [cx, cy]
    }
    const from = cmd === 'M' ? 2 : 0
    if (cmd === 'M' || cmd === 'L') {
      for (let i = from; i < n.length; i += 2) edge(n[i]!, n[i + 1]!)
    } else if (cmd === 'H') for (const v of n) edge(v, cy)
    else if (cmd === 'V') for (const v of n) edge(cx, v)
    else if (cmd === 'Z') edge(...start)
    else throw new Error(`Unhandled path command ${cmd}`)
  }
  return inside
}

describe('Ascent geometry', () => {
  it('puts every authored position on the playable floor', () => {
    const points: [string, Vec2][] = [
      ...MAP_CALLOUTS.map((c): [string, Vec2] => [c.id, c.position]),
      ...SAMPLE_OPERATORS.map((o): [string, Vec2] => [o.id, o.position]),
      ...SANDBOX_PRESETS.flatMap((p) => p.utilities.map((u): [string, Vec2] => [u.id, u.center])),
      ...SAMPLE_TEAMS.flatMap((t) => [
        ...t.castEvents.map((e): [string, Vec2] => [e.id, e.castPosition]),
        ...t.players.flatMap((p) => p.favoriteSpots.map((s): [string, Vec2] => [p.id, s])),
      ]),
      ...CALLOUT_SCRIPTS.flatMap((s) =>
        [...s.routeArrow, ...s.utilityMarks, s.warningMark].map((v): [string, Vec2] => [s.id, v]),
      ),
    ]
    expect(points.filter(([, v]) => !onFloor(v))).toEqual([])
  })

  it('converts GRID centimetres at the map scale', () => {
    const a = gridToMap(0, 0)
    const b = gridToMap(1000, 0)
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(10 * MAP_GEOMETRY.unitsPerMeter, 2)
  })

  it('flips to the defense side and back', () => {
    const p = gridToMap(-500, -2500)
    expect(flipPoint(p)).toEqual({ x: MAP_SIZE - p.x, y: MAP_SIZE - p.y })
    expect(flipPoint(flipPoint(p)).x).toBeCloseTo(p.x)
  })
})
