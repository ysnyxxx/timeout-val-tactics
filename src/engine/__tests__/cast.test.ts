import { describe, expect, it } from 'vitest'

import { ABILITY_REACH, choices } from '../../data/abilityReach.ts'
import type { MapGeometry } from '../../data/maps/types.ts'
import { ROOFS, roofOf } from '../../data/roofs.ts'
import { abilityImage, agentImage } from '../../components/tactics/agentArt.ts'
import { AGENT_SKILLS } from '../../data/agentSkills.ts'
import { abilityName, TACTIC_MAPS, toMap } from '../../data/tactics.ts'
import type { Vec2 } from '../../types/tactics.ts'
import type { Cast } from '../cast.ts'
import { cast, proUse, sizeOnly } from '../cast.ts'
import { BOUNCES, clampTarget, distance, onFloor, reachMap } from '../reach.ts'
import type { SkyPlace } from '../sky.ts'
import { popHeight, seenFromSky, skyAt } from '../sky.ts'

/** Two 50 m rooms, 4 m of wall between them. 10 units are 1 m. */
const box = (x: number) => [[x, 0, x + 500, 0, 3], [x + 500, 0, x + 500, 500, 3], [x + 500, 500, x, 500, 3], [x, 500, x, 0, 3]]
const rooms: MapGeometry = {
  scale: 1, offset: { x: 0, y: 0 }, unitsPerMeter: 10, gridToMap: [1, 0, 0, 0, 1, 0],
  floor: 'M0 0H500V500H0ZM540 0H1040V500H540Z',
  sites: [], lines: '', thinLines: '', circles: [], walls: [...box(0), ...box(540)],
}
const map = reachMap(rooms)
const from = { x: 400, y: 250 }
const next = { x: 600, y: 250 }

const run = (ability: string, to: Vec2, choice = 0, bend = 0, places: readonly SkyPlace[] = [], at = from): Cast =>
  cast(map, ability, ABILITY_REACH[ability]!, { from: at, to, choice, bend }, places)
const xs = (c: Cast) => c.zones.flatMap((z) => z.pieces.flat()).map((p) => p.x)

describe('Cypher camera', () => {
  const put = (to: Vec2) => clampTarget(map, ABILITY_REACH.spycam!, from, to)

  it('goes on the floor where the user puts it, and sees all around', () => {
    const at = put({ x: 300, y: 250 })
    expect(at).toEqual({ x: 300, y: 250 })
    const c = run('spycam', at)
    expect([c.problem, c.end]).toEqual([null, at])
    expect(c.warning).toContain('custom game')
    expect(Math.min(...xs(c))).toBeLessThan(200)
    expect(Math.max(...xs(c))).toBeGreaterThan(400)
  })

  it('sticks to a wall close by, and never goes further than 20 m', () => {
    const wall = put({ x: 495, y: 250 })
    expect(wall.x).toBeGreaterThan(499)
    expect(run('spycam', wall).warning).toBeNull()
    expect(distance(from, put({ x: 20, y: 250 }))).toBeCloseTo(200)
  })
})

describe('Phoenix flash', () => {
  it('bounces back off a wall and still pops', () => {
    const c = run('curveball', next, 0, 0, [], { x: 470, y: 250 })
    expect([c.flash, c.problem, c.bounces.length]).toEqual([true, null, 1])
    expect(c.end!.x).toBeLessThan(470)
    expect(c.line.every((q) => q.x <= 500)).toBe(true)
  })

  it('curves without a bounce when there is room', () => {
    const c = run('curveball', { x: 350, y: 250 }, 1, 0, [], { x: 200, y: 250 })
    expect(c.bounces).toEqual([])
    expect(c.end!.y).toBeGreaterThan(270)
  })
})

describe('walls', () => {
  it('throws bounce off a wall and land on the same side', () => {
    const c = run('snake-bite', next)
    expect(c.bounces).toHaveLength(1)
    expect(c.end!.x).toBeLessThan(500)
  })

  it('smokes, beams and moving walls go through', () => {
    expect(run('sky-smoke', next).end).toEqual(next)
    for (const id of ['paranoia', 'fault-line', 'toxic-screen', 'undercut']) expect(Math.max(...xs(run(id, next))), id).toBeGreaterThan(540)
  })

  it('Neon walls stop at the first wall', () => {
    expect(Math.max(...xs(run('fast-lane', next)))).toBeLessThanOrEqual(500)
  })

  it('Neon walls go over a box, to the wall behind it or 45 m', () => {
    const crate = [[300, 200, 340, 200, 3], [340, 200, 340, 300, 3], [340, 300, 300, 300, 3], [300, 300, 300, 200, 3]]
    const site = reachMap({ ...rooms, walls: [...rooms.walls, ...crate] })
    const lane = (x: number, to: number) =>
      cast(site, 'fast-lane', ABILITY_REACH['fast-lane']!, { from: { x, y: 250 }, to: { x: to, y: 250 }, choice: 0, bend: 0 }).end!.x
    expect(lane(100, 200)).toBeCloseTo(500)
    expect(lane(400, 200)).toBeCloseTo(0)
    expect(lane(20, 100)).toBeCloseTo(470)
  })

  it('stops an area that needs a clear view, but not one that goes through', () => {
    const near = { x: 480, y: 250 }
    expect(Math.max(...xs(run('seize', near)))).toBeLessThanOrEqual(500.01)
    expect(Math.max(...xs(run('gravnet', near)))).toBeGreaterThan(500)
  })
})

describe('bounces', () => {
  it('Sova arrows bounce as often as picked', () => {
    const up = { x: 460, y: 180 }
    for (const n of [0, 1, 2]) expect(run('recon-bolt', up, n).bounces).toHaveLength(n)
  })

  it("Neon's bolt goes off at both walls", () => {
    expect(run('relay-bolt', { x: 460, y: 180 }).zones).toHaveLength(2)
  })

  it('Wingman bounces and stays in the room', () => {
    for (const p of run('wingman', { x: 460, y: 180 }).line) expect(onFloor(map, p)).toBe(true)
  })

  it('Yoru flash needs a wall', () => {
    const open = reachMap({ ...rooms, walls: [] }, true)
    const c = cast(open, 'blindside', ABILITY_REACH.blindside!, { from, to: next, choice: 0, bend: 0 })
    expect(c.end).toBeNull()
    expect(c.problem).not.toBeNull()
  })
})

describe('KAY/O flash', () => {
  it('pops where it is dragged, up to 25 m', () => {
    const at = { x: 50, y: 250 }
    const to = { x: 200, y: 250 }
    expect(distance(run('flash-drive', to, 0, 0, [], at).end!, to)).toBeLessThan(0.01)
    const far = clampTarget(map, ABILITY_REACH['flash-drive']!, at, { x: 480, y: 250 })
    expect(far.x).toBeCloseTo(300, 5)
  })

  it('goes over the wall as a sky throw', () => {
    const c = run('flash-drive', next, 2)
    expect(c.end).toEqual(next)
    expect(c.bounces).toHaveLength(0)
  })

  it('a flash in the sky is seen on both sides of a wall', () => {
    const height = popHeight(BOUNCES['flash-drive']![0]!, 20)
    expect(height).toBeGreaterThan(10)
    const seen = seenFromSky(map, [], next, height, 25).flat().map((p) => p.x)
    expect(Math.min(...seen)).toBeLessThan(480)
    expect(Math.max(...seen)).toBeGreaterThan(700)
  })
})

describe('roofs', () => {
  const at = (name: string, p: Vec2, roof: SkyPlace['roof']): SkyPlace => ({ name, at: p, roof })

  it('blocks a sky throw from under a roof or into one', () => {
    const places = [at('Cave', from, 'roof'), at('Yard', next, 'open')]
    expect(run('flash-drive', next, 2, 0, places).problem).toContain('Cave')
    expect(run('nanoswarm', from, 1, 0, places, next).problem).toContain('Cave')
  })

  it('allows it with a warning when not sure', () => {
    const c = run('flash-drive', next, 2, 0, [at('Yard', from, 'open'), at('Hall', next, 'unsure')])
    expect(c.problem).toBeNull()
    expect(c.warning).toContain('Hall')
  })

  it('is not sure far away, behind a wall, or between two places', () => {
    const one = [at('Yard', from, 'open')]
    expect(skyAt(map, one, { x: 410, y: 250 }).roof).toBe('open')
    expect(skyAt(map, one, { x: 100, y: 250 }).roof).toBe('unsure')
    expect(skyAt(map, one, { x: 545, y: 250 }).roof).toBe('unsure')
    expect(skyAt(map, [...one, at('Cave', { x: 420, y: 250 }, 'roof')], { x: 410, y: 250 }).roof).toBe('unsure')
  })
})

describe('wall skills', () => {
  it("Cypher's wire needs a second wall in 15 m", () => {
    const wall = clampTarget(map, ABILITY_REACH.trapwire!, from, next)
    expect(run('trapwire', wall).problem).not.toBeNull()
    expect(run('shear', wall).zones).toHaveLength(1)
  })

  it('Vyse flash can go through the wall', () => {
    const to = clampTarget(map, ABILITY_REACH['arc-rose']!, from, next)
    expect(run('arc-rose', to).end!.x).toBeLessThan(500)
    expect(run('arc-rose', to, 1).end!.x).toBeGreaterThan(540)
  })
})

describe('agents', () => {
  it('every skill belongs to one agent and has rules, a name and an icon', () => {
    const listed = Object.values(AGENT_SKILLS).flat()
    expect(new Set(listed).size).toBe(listed.length)
    expect([...listed].sort()).toEqual(Object.keys(ABILITY_REACH).sort())
    for (const id of listed) {
      expect(abilityName(id), id).not.toBe(id)
      expect(abilityImage(id), id).not.toBeNull()
    }
    for (const agent of Object.keys(AGENT_SKILLS)) expect(agentImage(agent), agent).not.toBeNull()
  })
})

describe('steered skills', () => {
  it('bends', () => {
    const corners = (bend: number) => run('high-tide', next, 0, bend).zones[0]!.pieces[0]!.length
    expect(corners(5)).toBeGreaterThan(corners(0))
  })
  it('a curved flash turns left or right', () => {
    const to = { x: 100, y: 250 }
    const at = { x: 50, y: 250 }
    expect(run('curveball', to, 0, 0, [], at).end!.y).toBeLessThan(250)
    expect(run('curveball', to, 1, 0, [], at).end!.y).toBeGreaterThan(250)
  })
})

describe('shipped maps', async () => {
  const maps = await Promise.all(TACTIC_MAPS.flatMap((m) => (m.load === null ? [] : [m.load()])))

  it.each(maps)('$name: roof list uses real place names', (m) => {
    const names = m.places.map((p) => p.name)
    const { open, roof } = ROOFS[m.id]!
    for (const name of [...open, ...roof]) expect(names, name).toContain(name)
    expect(open.filter((name) => roof.includes(name))).toEqual([])
  })

  it.each(maps)('$name: every skill and choice gives a finite result', (m) => {
    const reach = reachMap(m.geometry, m.id === 'abyss')
    const places = m.places.map((p) => ({ name: p.name, at: p.position, roof: roofOf(m.id, p.name) }))
    const starts = m.spots.filter((_, i) => i % 40 === 0).map((t) => toMap(m.geometry, t.pos)).filter((p) => onFloor(reach, p))
    for (const [id, spec] of Object.entries(ABILITY_REACH)) {
      for (const at of starts.slice(0, 3)) {
        const to = clampTarget(reach, spec, at, { x: at.x + 60, y: at.y - 40 })
        for (let choice = 0; choice < Math.max(1, choices(spec).length); choice++) {
          const c = cast(reach, id, spec, { from: at, to, choice, bend: 0 }, places)
          for (const p of [...c.line, ...c.zones.flatMap((z) => z.pieces.flat())]) expect(Number.isFinite(p.x + p.y), id).toBe(true)
          expect(c.end === null, id).toBe(c.problem !== null)
        }
      }
    }
  }, 20_000) // About 2 s alone, but slow computers and busy CI need longer.
})

describe('pro spots', () => {
  it('draw every smoke at its published size', () => {
    const wide = (ability: string) => {
      const x = xs(run(ability, { x: 250, y: 250 }))
      return (Math.max(...x) - Math.min(...x)) / 10
    }
    expect(wide('dark-cover')).toBeCloseTo(8.2, 1)
    expect(wide('sky-smoke')).toBeCloseTo(8.3, 1)
    expect(wide('nebula-dissipate')).toBeCloseTo(9.5, 1)
  })

  it('show only the size when the data does not say where it lands', () => {
    const size = (ability: string, angle: number | null) => sizeOnly(ABILITY_REACH[ability]!, angle)
    expect(size('dark-cover', null)).toBe(true)
    expect(size('snake-bite', 0)).toBe(true)
    // The direction is enough here, and the drone covers nothing.
    expect(size('paranoia', 0)).toBe(false)
    expect(size('owl-drone', 0)).toBe(false)
    for (const spec of Object.values(ABILITY_REACH)) {
      expect(sizeOnly(spec, 0) && proUse(spec, from, 0, 10) !== null).toBe(false)
    }
  })
})
