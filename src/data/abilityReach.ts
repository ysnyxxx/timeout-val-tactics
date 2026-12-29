/**
 * How each ability travels, what stops it, and what it covers.
 *
 * Numbers are from the official VALORANT wiki (wiki.playvalorant.com, read
 * 23 December 2026, PC values). Where the wiki gives none, the number is this
 * app's estimate: `known: false` for range, `rough` for size. The UI then says
 * "about".
 */
export type ReachMode =
  /** Placed from the map screen or through walls: only distance matters. */
  | 'map'
  /** Put on the floor in view. */
  | 'sight'
  /** Stuck to a wall in view. */
  | 'wall'
  /** Thrown in an arc: bounces off walls and lands on the floor. */
  | 'throw'
  /** Flies straight and sticks to a wall, after its bounces. */
  | 'bolt'
  /** Goes straight through walls. */
  | 'beam'
  /** Goes straight and stops at the first wall. */
  | 'lane'
  /** Steered in the air, stops at a wall. */
  | 'steer'
  /** A creature or drone that is steered around corners. */
  | 'walk'
  /** Runs straight and bounces off walls. */
  | 'run'
  /** Runs straight, slides along a slanted wall, stops at a flat one. */
  | 'slide'
  /** Goes off around the player. */
  | 'self'
  /** Always goes the same distance, through walls. */
  | 'fixed'
  /** Flash that bounces off walls, then pops. */
  | 'bounce'
  /** Flash that curves around a corner. */
  | 'curve'
  /** Goes through one wall and goes off on the other side. */
  | 'through'

export type AreaShape =
  | 'circle'
  /** Everything the skill can see from where it stands. */
  | 'cone'
  /** A solid wall across the throw, turned with the options. */
  | 'bar'
  /** A wall across the whole map. */
  | 'divide'
  /** Four walls from the middle. */
  | 'cross'
  /** From one wall straight across to the next. Needs both walls. */
  | 'wire'
  /** Straight out of a wall, up to its full length. */
  | 'fence'
  /** A box in front of a wall. */
  | 'box'
  /** A path of blasts, turned with the options. */
  | 'strip'

/** What the choices under a placed skill do. */
export type Choice = 'bounces' | 'sky' | 'turn' | 'side' | 'far-side' | 'underhand' | 'slow'

export interface AbilityReach {
  readonly mode: ReachMode
  /** Metres. Infinity = the whole map. */
  readonly range: number
  /** Radius, or half the width of a beam, in metres. 0 when there is no area to draw. */
  readonly size: number
  /** The range is published, not estimated. */
  readonly known: boolean
  /** The size is this app's estimate. */
  readonly rough?: boolean
  readonly shape?: AreaShape
  /** Length of a wall, box or strip, in metres. */
  readonly length?: number
  /** Full-height walls stop the effect. */
  readonly blocked?: boolean
  /** A beam that starts this far in front of the agent. */
  readonly start?: number
  /** The player picks the length, from this many metres up. */
  readonly shortest?: number
  /** The player can bend the path. */
  readonly bends?: boolean
  /** Where a flat throw lands, worked out from the published speed and gravity. */
  readonly flat?: number
  /** Bounces before it sticks: the most the player can choose. */
  readonly bounces?: number
  /** Always bounces this many times and goes off at each wall. */
  readonly everyHit?: boolean
  readonly choice?: Choice
  /** The player picks where a flash pops, up to `range`. */
  readonly free?: boolean
  /** Pops as a flash, though it travels like another kind. */
  readonly flash?: boolean
  /** A wall skill that can also go on the floor in view. */
  readonly floor?: boolean
  /** A throw that sticks to the first thing it hits. */
  readonly sticks?: boolean
  /** What it does and for how many seconds. */
  readonly time?: readonly [string, number]
}

type More = Partial<Omit<AbilityReach, 'mode' | 'range' | 'size' | 'known'>>

const reach = (mode: ReachMode, range: number, size = 0, known = false, more: More = {}): AbilityReach => ({
  mode, range, size, known, ...more,
})

/** Speed (m/s) and gravity (m/s²) of the wiki's throw classes. */
export const THROW_CLASS = {
  underhand: [6.3, 2.94],
  1: [16.5, 6.86],
  1.3: [20, 6.86],
  2: [18, 2.94],
  3: [29, 4.41],
  4: [41.25, 2.94],
  5: [41.25, 1.47],
} as const

const EYE_HEIGHT = 1.6
/** Roofs and the sky limit cut off longer lobs. Estimate. */
const LONGEST_LOB = 60

/** A thrown skill. `air` is the longest time it can fly before it drops. */
function thrown(kind: 1 | 1.3 | 2 | 3, size: number, more: More = {}, air = Infinity): AbilityReach {
  const [speed, gravity] = THROW_CLASS[kind]
  const range = Math.min(LONGEST_LOB, speed ** 2 / gravity, speed * air)
  const flat = Math.min(range, speed * Math.sqrt((2 * EYE_HEIGHT) / gravity))
  return reach('throw', range, size, false, { flat, choice: 'sky', ...more })
}

const BLOCKED = { blocked: true } as const

export const ABILITY_REACH: Readonly<Record<string, AbilityReach>> = {
  // Astra
  'nebula-dissipate': reach('map', Infinity, 4.75, true),
  'gravity-well': reach('map', Infinity, 4.75, true, { time: ['Pulls for', 2] }),
  'nova-pulse': reach('map', Infinity, 4.75, true, { time: ['Stuns for', 2.5] }),
  'cosmic-divide': reach('map', Infinity, 0, true, { shape: 'divide', choice: 'turn', time: ['Lasts', 21] }),
  // Breach
  aftershock: reach('through', 35, 3, true, { length: 10 }),
  flashpoint: reach('through', 35, 0, true, { time: ['Blinds for up to', 2.25] }),
  'fault-line': reach('beam', 64, 4, true, { start: 8, shortest: 8, time: ['Stuns for', 2.5] }),
  'rolling-thunder': reach('beam', 40, 9, true, { start: 8, time: ['Stuns for', 4] }),
  // Brimstone
  incendiary: thrown(3, 4.5, { ...BLOCKED, time: ['Burns for', 8] }),
  'sky-smoke': reach('map', 55, 4.15, true, { time: ['Lasts', 19.25] }),
  'stim-beacon': thrown(1, 6, { time: ['Lasts', 12] }),
  'orbital-strike': reach('map', 60, 9, true, { time: ['Burns for', 3.75] }),
  // Chamber
  trademark: reach('sight', 12, 10, true, { ...BLOCKED, time: ['Slows for', 4] }),
  // Clove
  meddle: thrown(3, 4, { ...BLOCKED, time: ['Weakens for', 5] }),
  ruse: reach('map', 60, 4, true, { time: ['Lasts', 14] }),
  // Cypher
  'cyber-cage': thrown(1.3, 3.72, { time: ['Lasts', 7.25] }),
  // The wiki says walls only. The floor was asked for by a player on the team, so the app warns about it.
  spycam: reach('wall', 20, 40, true, { shape: 'cone', rough: true, floor: true }),
  trapwire: reach('wall', 20, 15, true, { shape: 'wire' }),
  'neural-theft': reach('sight', 18, 0, true),
  // Deadlock
  annihilation: reach('bolt', 40, 6.5, true, { bounces: 1 }),
  'barrier-mesh': thrown(1.3, 10, { shape: 'cross', time: ['Lasts', 30] }),
  gravnet: thrown(2, 6.5),
  'sonic-sensor': reach('wall', 14, 4, true, { shape: 'box', length: 9, time: ['Stuns for', 2.5] }),
  // Fade
  haunt: thrown(2, 30, { ...BLOCKED, time: ['Trail lasts', 12] }, 1.5),
  nightfall: reach('beam', 40, 10, true, { time: ['Marks for', 8] }),
  prowler: reach('walk', 25, 0, true, { time: ['Hunts for', 2.5] }),
  seize: thrown(2, 6.58, { ...BLOCKED, time: ['Holds for', 4.5] }, 1.5),
  // Gekko
  dizzy: reach('bounce', 11.7, 45, false, { free: true, choice: 'sky', time: ['Blinds for', 2] }),
  'mosh-pit': thrown(2, 6.2, { ...BLOCKED, time: ['Goes off after', 3] }),
  thrash: reach('walk', 67, 5, false, { time: ['Holds for', 6] }),
  wingman: reach('run', 31.5, 0, true, { time: ['Stuns for', 2.5] }),
  // Harbor
  cove: reach('map', 80, 4.6, true, { time: ['Lasts', 19.25] }),
  'high-tide': reach('beam', 60, 0.6, true, { shortest: 5, bends: true, time: ['Lasts', 15] }),
  'storm-surge': thrown(3, 6, { time: ['Blinds for', 2] }),
  reckoning: reach('beam', 34, 10.5, true, { time: ['Blinds for', 3] }),
  // Hush. The wiki has no reach or size for these; the sizes are from the open-source Icarus app.
  flashbulb: reach('bounce', 30, 0, false, { free: true, choice: 'sky', time: ['Blinds for up to', 1.5] }),
  displacement: thrown(2, 5.75, { ...BLOCKED, time: ['Stuns for', 1.4] }),
  suspension: reach('steer', 40, 7, false, { ...BLOCKED, bends: true, time: ['Lifts for', 4] }),
  // Iso
  contingency: reach('beam', 32.5, 2.3, true, { start: 5, rough: true, choice: 'slow', time: ['Lasts', 5.4] }),
  undercut: reach('beam', 34.9, 3, true, { time: ['Blocks skills for', 4] }),
  'kill-contract': reach('beam', 36, 7.5, true),
  // Jett
  cloudburst: reach('steer', 45, 3.35, false, { bends: true, time: ['Lasts', 2.5] }),
  // KAY/O
  // The wiki gives speed and time (29 m flat out), not distance. 25 m fits a throw aimed a little up.
  'flash-drive': reach('bounce', 25, 0, false, { free: true, choice: 'underhand', time: ['Blinds for up to', 2.25] }),
  'frag-ment': thrown(2, 4, { ...BLOCKED, time: ['Explodes for', 4] }),
  'zero-point': reach('bolt', LONGEST_LOB, 15, false, { bounces: 0, choice: 'sky', time: ['Blocks skills for', 8] }),
  'null-cmd': reach('self', 0, 42.5, true, { time: ['Blocks skills for', 4] }),
  // Killjoy
  alarmbot: reach('sight', 10, 5.5, true, { time: ['Weakens for', 4] }),
  nanoswarm: thrown(2, 4.5, { time: ['Burns for', 5] }),
  turret: reach('sight', 4.5, 35, true, { shape: 'cone', rough: true }),
  lockdown: reach('sight', 1, 32.5, false, { time: ['Holds for', 8] }),
  // Miks
  'm-pulse': thrown(3, 5.5, { time: ['Stuns for up to', 2] }),
  waveform: reach('map', 55.5, 4.72, true, { time: ['Lasts', 16.75] }),
  bassquake: reach('beam', 40, 30, true, { shape: 'cone', time: ['Slows for', 8] }),
  // Neon
  'fast-lane': reach('lane', 45, 1.75, true, { time: ['Lasts', 4] }),
  'relay-bolt': reach('bolt', 120, 5, false, { bounces: 1, everyHit: true, time: ['Stuns for', 2.5] }),
  // Omen
  'dark-cover': reach('map', 80, 4.1, true, { time: ['Lasts', 15] }),
  paranoia: reach('beam', 25, 4.3, true, { time: ['Blinds for', 2] }),
  // Phoenix
  blaze: reach('beam', 21, 0.6, true, { shortest: 1, bends: true, time: ['Lasts', 8] }),
  curveball: reach('curve', 9, 0, false, { choice: 'side', time: ['Blinds for up to', 1.5] }),
  'hot-hands': thrown(2, 4.5, { ...BLOCKED, time: ['Burns for', 4] }, 1.5),
  // Raze
  'boom-bot': reach('run', 28, 0, false, { time: ['Hunts for', 5] }),
  'paint-shells': thrown(2, 5.5, BLOCKED, 2.25),
  'blast-pack': thrown(1, 5, { sticks: true, time: ['Goes off after', 5] }),
  showstopper: reach('bolt', 100, 7, false, { ...BLOCKED, bounces: 0 }),
  // Reyna
  leer: reach('fixed', 10, 0, true, { time: ['Blinds for', 1.6] }),
  // Sage
  'barrier-orb': reach('sight', 15, 0.75, true, { shape: 'bar', length: 10.4, choice: 'turn', time: ['Lasts', 40] }),
  'slow-orb': thrown(3, 6.5, { ...BLOCKED, rough: true, time: ['Lasts', 7] }),
  // Skye
  regrowth: reach('self', 0, 18, true, BLOCKED),
  trailblazer: reach('walk', 45, 3.5, false, { time: ['Stuns for up to', 4] }),
  'guiding-light': reach('steer', 36, 0, true, { bends: true, flash: true, time: ['Blinds for up to', 2.25] }),
  // Sova
  'owl-drone': reach('walk', 45, 0, false, { time: ['Flies for', 7] }),
  'recon-bolt': reach('bolt', LONGEST_LOB, 30, false, { bounces: 2, ...BLOCKED, choice: 'bounces' }),
  'shock-bolt': reach('bolt', LONGEST_LOB, 4, false, { bounces: 2, ...BLOCKED, choice: 'bounces' }),
  "hunter's-fury": reach('beam', 66, 1.76, true),
  // Tejo
  armageddon: reach('map', 52.5, 6, true, { shape: 'strip', length: 32, choice: 'turn' }),
  'guided-salvo': reach('map', 45, 4.5, true),
  'special-delivery': reach('bolt', LONGEST_LOB, 5.25, false, { bounces: 1, choice: 'bounces', time: ['Stuns for', 2.5] }),
  'stealth-drone': reach('walk', 45, 16, false, { ...BLOCKED, time: ['Blocks skills for', 8] }),
  // Veto
  crosscut: reach('sight', 20, 30, true),
  chokehold: thrown(2, 6.58, { ...BLOCKED, time: ['Holds for', 4.5] }),
  interceptor: reach('fixed', 10, 18, false, { ...BLOCKED, rough: true }),
  // Viper
  "viper's-pit": reach('sight', 7.25, 9, true),
  'poison-cloud': thrown(2, 4.5),
  'toxic-screen': reach('beam', 60, 0.6, true),
  'snake-bite': thrown(3, 4.5, { ...BLOCKED, time: ['Burns for', 6.5] }),
  // Vyse
  'arc-rose': reach('wall', 20, 0, true, { choice: 'far-side', time: ['Blinds for up to', 2] }),
  razorvine: thrown(3, 6.25, { time: ['Lasts', 6] }),
  shear: reach('wall', 15, 12, true, { shape: 'fence', time: ['Lasts', 6] }),
  'steel-garden': reach('self', 0, 28, true, { time: ['Blocks guns for', 8] }),
  // Waylay
  saturate: thrown(3, 6, { ...BLOCKED, time: ['Slows for', 3] }, 1),
  'convergent-paths': reach('beam', 39, 6.75, true, { start: 3, time: ['Slows for', 6] }),
  // Yoru
  blindside: reach('bounce', 58, 0, true, { time: ['Blinds for up to', 1.5] }),
  fakeout: reach('slide', 60, 0, false, { time: ['Runs for', 10] }),
}

/** A distance in words, with "about" when it is this app's estimate. */
export const metres = (n: number, known: boolean) =>
  `${known ? '' : 'about '}${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} m`

/** A throw up and over walls. */
export const SKY_THROW = 'Sky throw, over walls'

export const isSky = (spec: AbilityReach, choice: number) => choices(spec)[choice] === SKY_THROW

/** The skill as used: a short throw doesn't go as far. */
export function withChoice(spec: AbilityReach, choice: number): AbilityReach {
  return spec.choice === 'underhand' && choice === 1 ? { ...spec, range: THROW_CLASS.underhand[0] } : spec
}

/** The choices under a placed skill, in words. The first one is the default. */
export function choices(spec: AbilityReach): readonly string[] {
  switch (spec.choice) {
    case 'bounces':
      return [...['No bounce', '1 bounce', '2 bounces'].slice(0, spec.bounces! + 1), SKY_THROW]
    case 'sky':
      return [spec.mode === 'bolt' ? 'Straight' : 'Normal throw', SKY_THROW]
    case 'turn':
      return ['Across', 'Turn 45°', 'Turn 90°', 'Turn 135°']
    case 'side':
      return ['Curve left', 'Curve right']
    case 'far-side':
      return ['This side of the wall', 'Other side']
    case 'underhand':
      return ['Normal throw', 'Short throw', SKY_THROW]
    case 'slow':
      return ['Fast', 'Slow']
    case undefined:
      return []
  }
}
