/**
 * TIMEOUT - built-in map and sample dataset.
 *
 * The Ascent floor plan and walls are adapted from Icarus (Apache-2.0), see
 * `maps/ascentGeometry.ts` and NOTICE. The map design belongs to Riot Games.
 * There are no agent portraits or in-game images. Icons are lucide-react.
 *
 * All match data here is SYNTHETIC and clearly labelled "Sample Team A/B".
 * It is not GRID data and must never be presented as real match data.
 */

import type {
  CalloutScript,
  HistoricalCastEvent,
  MapCallout,
  OperatorNode,
  SampleTeam,
  SandboxPreset,
  Vec2,
  WallSegment,
} from '../types/tactics.ts'
import { degToRad } from '../types/tactics.ts'
import { mapEdges, onFloor, reachMap } from '../engine/reach.ts'
import { ASCENT_GEOMETRY } from './maps/ascentGeometry.ts'

/** The app works in a square 1000x1000 map space. */
export const MAP_SIZE = 1000

/** Display label for the map badge. */
export const MAP_LABEL = 'Ascent'

/** The map being drawn. */
export const MAP_GEOMETRY = ASCENT_GEOMETRY

/** Source drawing units -> map space. Positions below are read off the drawing. */
function at(x: number, y: number): Vec2 {
  const { scale, offset } = MAP_GEOMETRY
  return { x: x * scale + offset.x, y: y * scale + offset.y }
}

/** Turn a map-space point half way round, for a defense-side-up view. */
export function flipPoint(point: Vec2): Vec2 {
  return { x: MAP_SIZE - point.x, y: MAP_SIZE - point.y }
}

/** GRID x, y (centimetres) -> map space, attack side up. */
export function gridToMap(x: number, y: number): Vec2 {
  const [a, b, c, d, e, f] = MAP_GEOMETRY.gridToMap as [
    number, number, number, number, number, number,
  ]
  return { x: a * x + b * y + c, y: d * x + e * y + f }
}

/** Radius of a Brimstone or Omen smoke, about 4.1 m, in map units. */
export const SMOKE_RADIUS = 27

const PLANES: Readonly<Record<number, WallSegment['blocks']>> = {
  1: ['ground'],
  2: ['elevated'],
  3: ['ground', 'elevated'],
}

/**
 * Lines that block sight. `ground` is standing eye height on the floor beside
 * the wall; `elevated` is one storey (3 m) higher. So a box blocks `ground`
 * only, which is what makes the Heaven case behave honestly.
 */
export const MAP_WALLS: readonly WallSegment[] = [
  ...MAP_GEOMETRY.walls.map(([x1, y1, x2, y2, planes], i) => ({
    id: `wall-${i}`,
    a: at(x1!, y1!),
    b: at(x2!, y2!),
    blocks: PLANES[planes!]!,
  })),
  // The edge of the floor blocks sight too, so no sightline leaves the map.
  ...mapEdges(MAP_GEOMETRY).map(({ a, b }, i) => ({ id: `edge-${i}`, a, b, blocks: PLANES[3]! })),
]

/** Is this point on the drawn floor? */
export function isWalkable(point: Vec2): boolean {
  return onFloor(reachMap(MAP_GEOMETRY), point)
}

function callout(
  id: string,
  name: string,
  x: number,
  y: number,
  site: MapCallout['site'],
  plane: MapCallout['plane'] = 'ground',
): MapCallout {
  return { id, name, position: at(x, y), plane, site }
}

/** Named places for the callout-names layer and the site filter. */
export const MAP_CALLOUTS: readonly MapCallout[] = [
  callout('c-a-site', 'A Site', 362, 158, 'a'),
  callout('c-heaven', 'Heaven', 363, 116, 'a', 'elevated'),
  callout('c-a-window', 'Window', 304, 117, 'a', 'elevated'),
  callout('c-a-main', 'A Main', 340, 229, 'a'),
  callout('c-a-lobby', 'A Lobby', 306, 288, 'a'),
  callout('c-door', 'Door', 338, 194, 'a'),
  callout('c-garden', 'Garden', 286, 137, 'a'),
  callout('c-wine', 'Wine', 404, 222, 'a'),
  callout('c-tree', 'Tree', 293, 185, 'a'),
  callout('c-mid', 'Mid', 200, 222, 'mid'),
  callout('c-mid-bottom', 'Mid Bottom', 198, 183, 'mid'),
  callout('c-mid-top', 'Mid Top', 237, 314, 'mid'),
  callout('c-catwalk', 'Catwalk', 225, 270, 'mid'),
  callout('c-cubby', 'Cubby', 264, 215, 'mid'),
  callout('c-pizza', 'Pizza', 212, 143, 'mid'),
  callout('c-market', 'Market', 167, 141, 'mid'),
  callout('c-mid-link', 'Mid Link', 153, 244, 'mid'),
  callout('c-b-site', 'B Site', 58, 148, 'b'),
  callout('c-boathouse', 'Boat House', 15, 127, 'b'),
  callout('c-b-main', 'B Main', 105, 186, 'b'),
  callout('c-b-lobby', 'B Lobby', 90, 260, 'b'),
]

/* ---------------------------------------------------------------------------
 * Enemy Operator nodes
 * ------------------------------------------------------------------------ */

/**
 * `op-heaven` is deliberately `elevated`. Dropping a ground smoke under it is
 * the scenario that proves our honesty guard: the angle stays OPEN and the UI
 * says so, instead of quietly reporting it blocked.
 */
export const SAMPLE_OPERATORS: readonly OperatorNode[] = [
  {
    id: 'op-heaven',
    label: 'Heaven OP',
    position: at(363, 117),
    plane: 'elevated',
    aimAngle: degToRad(90),
    fovDeg: 55,
    range: 430,
  },
  {
    id: 'op-a-main',
    label: 'A Main OP',
    position: at(400, 228),
    plane: 'ground',
    aimAngle: degToRad(180),
    fovDeg: 50,
    range: 400,
  },
  {
    id: 'op-mid',
    label: 'Mid OP',
    position: at(200, 190),
    plane: 'ground',
    aimAngle: degToRad(80),
    fovDeg: 45,
    range: 400,
  },
  {
    id: 'op-b-site',
    label: 'B Site Anchor',
    position: at(36, 165),
    plane: 'ground',
    aimAngle: degToRad(0),
    fovDeg: 40,
    range: 380,
  },
]

function opById(id: string): OperatorNode {
  const found = SAMPLE_OPERATORS.find((o) => o.id === id)
  if (found === undefined) throw new Error(`Unknown sample operator: ${id}`)
  return found
}

/* ---------------------------------------------------------------------------
 * Sandbox presets
 * ------------------------------------------------------------------------ */

export const SANDBOX_PRESETS: readonly SandboxPreset[] = [
  {
    id: 'preset-a-execute',
    name: 'A Execute vs OP',
    description:
      'Hit A against an OP in Heaven.',
    side: 'attack',
    site: 'a',
    operators: [opById('op-heaven'), opById('op-a-main')],
    utilities: [
      {
        id: 'u-a-smoke-1',
        kind: 'smoke',
        center: at(360, 228),
        radius: SMOKE_RADIUS,
        plane: 'ground',
        locked: false,
      },
      {
        id: 'u-a-smoke-2',
        kind: 'smoke',
        center: at(331, 186),
        radius: SMOKE_RADIUS,
        plane: 'ground',
        locked: false,
      },
      {
        id: 'u-a-recon',
        kind: 'recon',
        center: at(362, 150),
        radius: 120,
        plane: 'ground',
        locked: false,
      },
    ],
  },
  {
    id: 'preset-mid-control',
    name: 'Mid Control',
    description:
      'Take Mid against an OP.',
    side: 'attack',
    site: 'mid',
    operators: [opById('op-mid')],
    utilities: [
      {
        id: 'u-mid-smoke-1',
        kind: 'smoke',
        center: at(206, 232),
        radius: SMOKE_RADIUS,
        plane: 'ground',
        locked: false,
      },
      {
        id: 'u-mid-flash',
        kind: 'flash',
        center: at(224, 268),
        radius: 95,
        plane: 'ground',
        locked: false,
      },
    ],
  },
  {
    id: 'preset-b-default',
    name: 'B Default',
    description:
      'Basic B defense.',
    side: 'defense',
    site: 'b',
    operators: [opById('op-b-site')],
    utilities: [
      {
        id: 'u-b-smoke-1',
        kind: 'smoke',
        center: at(112, 165),
        radius: SMOKE_RADIUS,
        plane: 'ground',
        locked: false,
      },
      {
        id: 'u-b-recon',
        kind: 'recon',
        center: at(75, 140),
        radius: 115,
        plane: 'ground',
        locked: false,
      },
    ],
  },
]

/* ---------------------------------------------------------------------------
 * Synthetic sample teams
 *
 * SYNTHETIC DATA - NOT GRID DATA. Handles are deliberately unmistakable
 * placeholders (SMPL-*) so nothing here can be mistaken for a real player.
 * ------------------------------------------------------------------------ */

/** Build a reaction list from explicit counts, so every n is auditable. */
function reactions(
  prefix: string,
  retreat: number,
  reposition: number,
  repeek: number,
): SampleTeam['players'][number]['reactions'] {
  const out: { roundId: string; reaction: 'retreat' | 'reposition' | 'repeek' }[] = []
  let i = 0
  for (let k = 0; k < retreat; k++) out.push({ roundId: `${prefix}-r${i++}`, reaction: 'retreat' })
  for (let k = 0; k < reposition; k++) out.push({ roundId: `${prefix}-r${i++}`, reaction: 'reposition' })
  for (let k = 0; k < repeek; k++) out.push({ roundId: `${prefix}-r${i++}`, reaction: 'repeek' })
  return out
}

function cast(
  id: string,
  roundId: string,
  ability: HistoricalCastEvent['ability'],
  castPosition: Vec2,
  viewDeg: number,
  speed: number,
  plane: HistoricalCastEvent['plane'],
  playerId: string,
): HistoricalCastEvent {
  return {
    id,
    roundId,
    ability,
    castPosition,
    viewDirection: degToRad(viewDeg),
    movement: {
      speed,
      heading: speed < 1e-6 ? null : degToRad(viewDeg),
      state: speed < 10 ? 'stationary' : speed < 140 ? 'walking' : 'running',
    },
    plane,
    playerId,
  }
}

export const SAMPLE_TEAM_A: SampleTeam = {
  id: 'team-a',
  name: 'Sample Team A - Aggressive OP',
  playstyle:
    'Buys the OP early, holds long angles and peeks again after a smoke.',
  players: [
    {
      id: 'smpl-a1',
      handle: 'SMPL-A1',
      role: 'Operator',
      opBuyRate: 0.78,
      opBuyRounds: 41,
      favoriteSpots: [
        at(363, 117),
        at(400, 228),
        at(200, 190),
      ],
      reactions: reactions('a1', 3, 3, 8),
    },
    {
      id: 'smpl-a2',
      handle: 'SMPL-A2',
      role: 'Initiator',
      opBuyRate: 0.12,
      opBuyRounds: 33,
      favoriteSpots: [
        at(360, 228),
        at(293, 185),
      ],
      reactions: reactions('a2', 3, 4, 2),
    },
    {
      id: 'smpl-a3',
      handle: 'SMPL-A3',
      role: 'Controller',
      opBuyRate: 0.05,
      opBuyRounds: 28,
      favoriteSpots: [at(206, 232)],
      // n = 5 -> estimate shown, but tagged "Low sample".
      reactions: reactions('a3', 2, 2, 1),
    },
  ],
  castEvents: [
    cast('a-evt-1', 'a-r0', 'smoke', at(306, 262), 300, 0, 'ground', 'smpl-a1'),
    cast('a-evt-2', 'a-r1', 'smoke', at(340, 229), 285, 120, 'ground', 'smpl-a2'),
    cast('a-evt-3', 'a-r2', 'flash', at(318, 230), 0, 180, 'ground', 'smpl-a2'),
    cast('a-evt-4', 'a-r3', 'recon', at(306, 290), 290, 0, 'ground', 'smpl-a1'),
    cast('a-evt-5', 'a-r4', 'smoke', at(360, 116), 70, 0, 'elevated', 'smpl-a1'),
    cast('a-evt-6', 'a-r5', 'flash', at(224, 285), 250, 150, 'ground', 'smpl-a3'),
  ],
}

export const SAMPLE_TEAM_B: SampleTeam = {
  id: 'team-b',
  name: 'Sample Team B - Plays safe',
  playstyle:
    'Stays on site and falls back early.',
  players: [
    {
      id: 'smpl-b1',
      handle: 'SMPL-B1',
      role: 'Operator',
      opBuyRate: 0.64,
      opBuyRounds: 37,
      favoriteSpots: [
        at(36, 165),
        at(112, 165),
        at(75, 140),
      ],
      reactions: reactions('b1', 7, 3, 1),
    },
    {
      id: 'smpl-b2',
      handle: 'SMPL-B2',
      role: 'Sentinel',
      opBuyRate: 0.08,
      opBuyRounds: 31,
      favoriteSpots: [at(58, 148)],
      // n = 4 -> estimate shown, tagged "Low sample".
      reactions: reactions('b2', 2, 1, 1),
    },
    {
      id: 'smpl-b3',
      handle: 'SMPL-B3',
      role: 'Flex (sub)',
      opBuyRate: 0.21,
      opBuyRounds: 12,
      favoriteSpots: [at(100, 187)],
      // ===================================================================
      // n = 2 -> DELIBERATE SPARSE CASE. Below INSUFFICIENT_DATA_THRESHOLD,
      // so the UI must render "Insufficient data" and NO probability bars.
      // Select SMPL-B3 in the OP Profiler to demo this to judges.
      // ===================================================================
      reactions: reactions('b3', 1, 1, 0),
    },
  ],
  castEvents: [
    cast('b-evt-1', 'b-r0', 'smoke', at(110, 187), 200, 0, 'ground', 'smpl-b1'),
    cast('b-evt-2', 'b-r1', 'recon', at(95, 188), 265, 110, 'ground', 'smpl-b1'),
    cast('b-evt-3', 'b-r2', 'smoke', at(60, 155), 20, 0, 'ground', 'smpl-b2'),
    cast('b-evt-4', 'b-r3', 'flash', at(85, 240), 275, 165, 'ground', 'smpl-b3'),
    cast('b-evt-5', 'b-r4', 'smoke', at(45, 115), 10, 0, 'ground', 'smpl-b2'),
  ],
}

export const SAMPLE_TEAMS: readonly SampleTeam[] = [SAMPLE_TEAM_A, SAMPLE_TEAM_B]

/** Headline describing the built-in dataset, shown in the Data Source badge. */
export const SAMPLE_DATA_LABEL = 'Example data'

/* ---------------------------------------------------------------------------
 * Timeout callout scripts (10-second spoken IGL lines)
 * ------------------------------------------------------------------------ */

export const CALLOUT_SCRIPTS: readonly CalloutScript[] = [
  {
    id: 'co-1',
    side: 'attack',
    lossReason: 'picked-by-op',
    adjustment: 'fast-execute',
    script:
      "OP in A Main keeps killing us. Dart first, then smoke Door and A Main. All five go fast. Don't peek before the smokes.",
    checklist: [
      'Dart before smokes',
      'Two players watch Heaven',
      'Go on three',
    ],
    routeArrow: [
      at(350, 232),
      at(357, 175),
    ],
    utilityMarks: [
      at(394, 228),
      at(325, 186),
    ],
    warningMark: at(363, 112),
    warningLabel: 'Heaven OP is up high. Ground smoke does NOT block it',
    utilityLabels: ['1 · SMOKE', '2 · SMOKE'],
    warningLabelShort: '✕ HEAVEN OP',
    siteLabel: 'ASCENT · A SITE',
  },
  {
    id: 'co-2',
    side: 'attack',
    lossReason: 'aggro-push',
    adjustment: 'default-bait',
    script:
      'They push every round. Two Mid, two A Main, one B. Flash when they push and trade fast. Then play with the extra player.',
    checklist: [
      'Flash Mid before anyone peeks',
      'Trade right away',
      'Call it when we get a kill',
    ],
    routeArrow: [
      at(236, 312),
      at(212, 255),
    ],
    utilityMarks: [
      at(240, 285),
      at(206, 237),
    ],
    warningMark: at(200, 190),
    warningLabel: 'Mid OP. Clear it before you cross',
    utilityLabels: ['1 · FLASH', '2 · SMOKE'],
    warningLabelShort: '✕ MID OP',
    siteLabel: 'ASCENT · MID',
  },
  {
    id: 'co-3',
    side: 'attack',
    lossReason: 'utility-stalled',
    adjustment: 'mid-split',
    script:
      'We use skills too early. Split through Mid. Take Catwalk and Cubby first. Save skills until we have Tree, then hit A from two sides.',
    checklist: [
      'No skills until we have Tree',
      'Clear Catwalk and Cubby first',
      'Both groups go together',
    ],
    routeArrow: [
      at(236, 316),
      at(262, 222),
    ],
    utilityMarks: [
      at(200, 203),
      at(326, 186),
    ],
    warningMark: at(228, 252),
    warningLabel: 'Catwalk can see Mid. Clear it before you cross',
    utilityLabels: ['1 · SMOKE', '2 · SMOKE'],
    warningLabelShort: '✕ CATWALK',
    siteLabel: 'ASCENT · MID → A',
  },
  {
    id: 'co-4',
    side: 'attack',
    lossReason: 'retake-failed',
    adjustment: 'fast-execute',
    script:
      'Hit B fast with all five. Smoke B Main and dart deep. Plant default and hold.',
    checklist: [
      'All five go, no lurk',
      'Dart before we go in',
      'Plant default, hold from boxes',
    ],
    routeArrow: [
      at(86, 235),
      at(68, 160),
    ],
    utilityMarks: [
      at(114, 165),
      at(108, 112),
    ],
    warningMark: at(40, 118),
    warningLabel: 'Someone holds the entry. Dart it first',
    utilityLabels: ['1 · SMOKE', '2 · DART'],
    warningLabelShort: '✕ ANCHOR',
    siteLabel: 'ASCENT · B SITE',
  },
  {
    id: 'co-5',
    side: 'defense',
    lossReason: 'picked-by-op',
    adjustment: 'default-bait',
    script:
      "They hunt us one by one. Don't hold long angles alone. Give up Main, hold from the boxes, and retake together.",
    checklist: [
      'Play in pairs',
      'Give Main, hold boxes',
      'Retake on the call',
    ],
    routeArrow: [
      at(70, 110),
      at(45, 150),
    ],
    utilityMarks: [
      at(118, 165),
      at(48, 165),
    ],
    warningMark: at(88, 232),
    warningLabel: "Don't hold this angle alone",
    utilityLabels: ['1 · SMOKE', '2 · SMOKE'],
    warningLabelShort: '✕ ENTRY',
    siteLabel: 'ASCENT · B SITE',
  },
  {
    id: 'co-6',
    side: 'defense',
    lossReason: 'aggro-push',
    adjustment: 'mid-split',
    script:
      'They keep splitting through Mid. Two go Mid early, flash, then fall back. Rotate the short way and set up before they come.',
    checklist: [
      'Two go Mid, fall back on contact',
      'Rotate the short way',
      'Call where they split',
    ],
    routeArrow: [
      at(200, 195),
      at(168, 142),
    ],
    utilityMarks: [
      at(198, 213),
      at(236, 312),
    ],
    warningMark: at(228, 262),
    warningLabel: "Catwalk can see Mid. A Mid smoke won't block it",
    utilityLabels: ['1 · SMOKE', '2 · FLASH'],
    warningLabelShort: '✕ CATWALK',
    siteLabel: 'ASCENT · MID',
  },
  {
    id: 'co-7',
    side: 'defense',
    lossReason: 'utility-stalled',
    adjustment: 'fast-execute',
    script:
      'We waste our skills. Save them. Wait until they really go in, then use everything and push together.',
    checklist: [
      'No skills until they go in',
      'Use everything at once',
      'Push together or not at all',
    ],
    routeArrow: [
      at(50, 120),
      at(100, 165),
    ],
    utilityMarks: [
      at(48, 160),
      at(126, 182),
    ],
    warningMark: at(88, 235),
    warningLabel: "Don't push before your team is ready",
    utilityLabels: ['1 · DART', '2 · SMOKE'],
    warningLabelShort: '✕ WAIT',
    siteLabel: 'ASCENT · B SITE',
  },
  {
    id: 'co-8',
    side: 'defense',
    lossReason: 'retake-failed',
    adjustment: 'default-bait',
    script:
      'We retake one by one and lose. Go together. Smoke the spike, flash, then four go in on the same count. Lurk watches flank.',
    checklist: [
      'Smoke the spike first',
      'Four go together',
      'Lurk stays on flank',
    ],
    routeArrow: [
      at(108, 125),
      at(66, 125),
    ],
    utilityMarks: [
      at(48, 150),
      at(118, 165),
    ],
    warningMark: at(95, 235),
    warningLabel: 'Watch the flank here',
    utilityLabels: ['1 · SMOKE', '2 · DART'],
    warningLabelShort: '✕ FLANK',
    siteLabel: 'ASCENT · B SITE',
  },
]

/** How well the returned callout matches the coach's three clicks. */
export type CalloutMatchQuality = 'exact' | 'partial' | 'fallback'

export interface ResolvedCallout {
  readonly script: CalloutScript
  readonly quality: CalloutMatchQuality
  /** Plain-language note for the confidence badge. Never colour alone. */
  readonly matchNote: string
}

/**
 * Resolve the three Timeout clicks to a callout script.
 *
 * There are 24 possible click combinations and 8 authored scripts, so this
 * degrades gracefully instead of ever producing a dead screen. The returned
 * `quality` is surfaced in the UI so a coach is never told a partial match is
 * an exact one.
 */
export function resolveCallout(
  side: CalloutScript['side'],
  lossReason: CalloutScript['lossReason'],
  adjustment: CalloutScript['adjustment'],
): ResolvedCallout {
  const exact = CALLOUT_SCRIPTS.find(
    (c) =>
      c.side === side &&
      c.lossReason === lossReason &&
      c.adjustment === adjustment,
  )
  if (exact !== undefined) {
    return {
      script: exact,
      quality: 'exact',
      matchNote: 'Made for your 3 picks.',
    }
  }

  const sameSideReason = CALLOUT_SCRIPTS.find(
    (c) => c.side === side && c.lossReason === lossReason,
  )
  if (sameSideReason !== undefined) {
    return {
      script: sameSideReason,
      quality: 'partial',
      matchNote:
        'Closest plan. Adjust it to your next plan.',
    }
  }

  const sameSide = CALLOUT_SCRIPTS.find((c) => c.side === side)
  if (sameSide !== undefined) {
    return {
      script: sameSide,
      quality: 'partial',
      matchNote:
        'Rough plan. Only the side matches.',
    }
  }

  // CALLOUT_SCRIPTS is non-empty, so this is unreachable in practice.
  const first = CALLOUT_SCRIPTS[0]!
  return {
    script: first,
    quality: 'fallback',
    matchNote: 'No plan for this yet.',
  }
}

/** Human labels for the Timeout trigger bar. */
export const LOSS_REASON_LABELS = {
  'picked-by-op': 'OP killed us',
  'aggro-push': 'They pushed',
  'utility-stalled': 'Skills wasted',
  'retake-failed': 'Retake failed',
} as const

export const ADJUSTMENT_LABELS = {
  'fast-execute': 'Fast hit',
  'default-bait': 'Slow and bait',
  'mid-split': 'Mid split',
} as const

/**
 * How far above an Operator the "ANGLE OPEN" badge is drawn, in map units. It
 * has to clear the Operator's ring and the name of the place they stand in.
 */
export const ANGLE_OPEN_OFFSET = 38

/** Font size of that badge, used for its clearance box. */
export const ANGLE_OPEN_FONT = 16
