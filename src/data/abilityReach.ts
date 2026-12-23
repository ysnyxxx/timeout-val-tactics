/**
 * How far each ability reaches and what stops it.
 *
 * `known` numbers are from the official VALORANT wiki (wiki.playvalorant.com,
 * read 23 December 2026, PC values). The wiki gives no range for most thrown
 * abilities; those are this app's estimates and the UI says "about".
 */
export type ReachMode =
  /** Placed from the map screen or through walls: only distance matters. */
  | 'map'
  /** Thrown or placed in view: full-height walls stop it. */
  | 'sight'
  /** Goes straight through walls for its whole length. */
  | 'beam'
  /** A creature or drone that walks around corners. */
  | 'walk'
  /** Goes off around the player. */
  | 'self'
  /** Bounces off walls, then pops. */
  | 'bounce'
  /** Goes through one wall and pops on the other side. */
  | 'through'

export interface AbilityReach {
  readonly mode: ReachMode
  /** Metres. Infinity = the whole map. */
  readonly range: number
  /** Radius, or half the width of a beam, in metres. 0 when there is no area to draw. */
  readonly size: number
  /** The range is published, not estimated. */
  readonly known: boolean
}

const reach = (mode: ReachMode, range: number, size = 0, known = false): AbilityReach => ({ mode, range, size, known })

const THROW = 30

export const ABILITY_REACH: Readonly<Record<string, AbilityReach>> = {
  'nebula-dissipate': reach('map', Infinity, 4.75, true),
  'gravity-well': reach('map', Infinity, 4.75, true),
  'nova-pulse': reach('map', Infinity, 4.75, true),
  aftershock: reach('through', 35, 3, true),
  flashpoint: reach('through', 35, 0, true),
  'fault-line': reach('beam', 56, 4),
  'rolling-thunder': reach('beam', 32, 9),
  incendiary: reach('sight', THROW, 4.5),
  'sky-smoke': reach('map', 55, 4.15, true),
  'stim-beacon': reach('sight', 8, 6),
  'orbital-strike': reach('map', 60, 9, true),
  trademark: reach('sight', 12, 10, true),
  meddle: reach('sight', THROW, 4),
  ruse: reach('map', 60, 4, true),
  'cyber-cage': reach('sight', 20, 3.7),
  spycam: reach('sight', 20, 0, true),
  trapwire: reach('sight', 20, 0, true),
  'neural-theft': reach('sight', 12),
  annihilation: reach('beam', 40, 1),
  'barrier-mesh': reach('sight', THROW, 6),
  gravnet: reach('sight', THROW, 6.5),
  'sonic-sensor': reach('sight', 20, 4.5),
  haunt: reach('sight', THROW, 30),
  nightfall: reach('beam', 40, 10, true),
  prowler: reach('walk', 25),
  seize: reach('sight', THROW, 6.6),
  dizzy: reach('sight', THROW),
  'mosh-pit': reach('sight', THROW, 6.2),
  thrash: reach('walk', 40, 6),
  wingman: reach('walk', 40),
  cove: reach('sight', THROW, 4.5),
  'high-tide': reach('beam', 60, 0.6),
  'storm-surge': reach('sight', THROW, 6),
  reckoning: reach('beam', 40, 10),
  contingency: reach('beam', 27.5, 2.3),
  undercut: reach('beam', 34.9, 3),
  'kill-contract': reach('beam', 36, 7.5),
  cloudburst: reach('sight', THROW, 3.4),
  'flash-drive': reach('bounce', 29),
  'frag-ment': reach('sight', THROW, 4),
  'zero-point': reach('sight', 45, 15),
  'null-cmd': reach('self', 0, 42.5),
  alarmbot: reach('sight', 10, 5.5, true),
  nanoswarm: reach('sight', THROW, 4.5),
  turret: reach('sight', 4.5, 0, true),
  lockdown: reach('sight', 5, 32.5),
  'fast-lane': reach('sight', 45),
  'relay-bolt': reach('sight', THROW, 5),
  'dark-cover': reach('map', 80, 4.1, true),
  paranoia: reach('beam', 25, 4.3, true),
  blaze: reach('beam', 21, 0.6),
  curveball: reach('sight', 15),
  'hot-hands': reach('sight', THROW, 4.75),
  'boom-bot': reach('walk', 40),
  'paint-shells': reach('sight', THROW, 6),
  leer: reach('map', 10, 0, true),
  'barrier-orb': reach('sight', 15, 5.2, true),
  'slow-orb': reach('sight', THROW, 6.5),
  'owl-drone': reach('walk', 45),
  'recon-bolt': reach('sight', 60, 30),
  'shock-bolt': reach('sight', 60, 4),
  "hunter's-fury": reach('beam', 66, 1.76, true),
  armageddon: reach('map', 55, 5),
  'guided-salvo': reach('map', 45, 4.5, true),
  'special-delivery': reach('sight', THROW, 5),
  'stealth-drone': reach('walk', 45),
  'poison-cloud': reach('sight', THROW, 4.5),
  'toxic-screen': reach('beam', 60, 0.6, true),
  'snake-bite': reach('sight', THROW, 4.5),
  'arc-rose': reach('sight', 20, 0, true),
  razorvine: reach('sight', 20, 6.25),
  shear: reach('sight', 15, 6, true),
  'steel-garden': reach('self', 0, 28),
  saturate: reach('sight', THROW, 6),
  'convergent-paths': reach('beam', 35, 7),
  blindside: reach('bounce', 30),
  fakeout: reach('sight', 30),
}
