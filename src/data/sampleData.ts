/**
 * TIMEOUT - built-in sample dataset.
 *
 * ORIGINAL WORK. ZERO RIOT ASSETS.
 * The geometry below is a minimalist ORIGINAL SCHEMATIC, hand-authored as
 * plain line segments in a normalized 1000x1000 coordinate space. It is
 * "Ascent-inspired" only in the sense that it reuses the public callout
 * VOCABULARY (A Site, Heaven, Tree, Mid, B Site) the way a coach's whiteboard
 * does. It contains no Riot map art, no traced geometry, no agent portraits
 * and no copyrighted imagery of any kind. All icons are lucide-react.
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
  WallSegment,
} from '../types/tactics.ts'
import { degToRad } from '../types/tactics.ts'

/** The schematic is authored in a square 1000x1000 space. */
export const MAP_SIZE = 1000

/** Display label for the map badge. Original schematic, not Riot art. */
export const MAP_LABEL = 'Ascent'

function wall(
  id: string,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  blocks: WallSegment['blocks'],
  callout?: string,
): WallSegment {
  return { id, a: { x: ax, y: ay }, b: { x: bx, y: by }, blocks, callout }
}

const BOTH: WallSegment['blocks'] = ['ground', 'elevated']
const GROUND_ONLY: WallSegment['blocks'] = ['ground']

/**
 * Original schematic wall segments.
 *
 * `BOTH` = full-height geometry (outer shell, solid buildings).
 * `GROUND_ONLY` = boxes / half-walls a raised observer can see over. This
 * distinction is what makes the Heaven case behave honestly.
 */
export const SCHEMATIC_WALLS: readonly WallSegment[] = [
  // --- Outer shell -------------------------------------------------------
  wall('shell-n', 60, 60, 940, 60, BOTH),
  wall('shell-e', 940, 60, 940, 940, BOTH),
  wall('shell-s', 940, 940, 60, 940, BOTH),
  wall('shell-w', 60, 940, 60, 60, BOTH),

  // --- A Site (north-east) ----------------------------------------------
  wall('a-site-w', 620, 120, 620, 300, BOTH, 'A Site'),
  wall('a-site-s', 620, 300, 860, 300, BOTH, 'A Site'),
  wall('a-box-1', 700, 160, 760, 160, GROUND_ONLY, 'A Site boxes'),
  wall('a-box-2', 760, 160, 760, 220, GROUND_ONLY, 'A Site boxes'),

  // --- A Main (east approach) -------------------------------------------
  wall('a-main-n', 860, 300, 860, 470, BOTH, 'A Main'),
  wall('a-main-s', 700, 470, 860, 470, BOTH, 'A Main'),

  // --- Heaven (raised platform overlooking A) ---------------------------
  // Authored GROUND_ONLY so a Heaven observer sees over it - the whole point.
  wall('heaven-lip-w', 640, 130, 640, 240, GROUND_ONLY, 'Heaven'),
  wall('heaven-lip-s', 640, 240, 740, 240, GROUND_ONLY, 'Heaven'),

  // --- Tree (cover between A and Mid) -----------------------------------
  wall('tree-w', 520, 200, 520, 290, GROUND_ONLY, 'Tree'),
  wall('tree-e', 580, 200, 580, 290, GROUND_ONLY, 'Tree'),

  // --- Door / Market (mid connectors) -----------------------------------
  wall('door-n', 430, 420, 430, 500, BOTH, 'Door'),
  wall('door-s', 430, 560, 430, 640, BOTH, 'Door'),
  wall('market-w', 250, 430, 250, 560, BOTH, 'Market'),

  // --- Mid (central corridor) -------------------------------------------
  wall('mid-n', 430, 420, 620, 420, BOTH, 'Mid'),
  wall('mid-s', 430, 640, 620, 640, BOTH, 'Mid'),
  wall('catwalk-1', 540, 470, 600, 470, GROUND_ONLY, 'Catwalk'),

  // --- B Site (south-west) ----------------------------------------------
  wall('b-site-n', 140, 680, 380, 680, BOTH, 'B Site'),
  wall('b-site-e', 380, 680, 380, 880, BOTH, 'B Site'),
  wall('b-box-1', 220, 760, 280, 760, GROUND_ONLY, 'B Site boxes'),
  wall('b-box-2', 280, 760, 280, 820, GROUND_ONLY, 'B Site boxes'),

  // --- B Main (south approach) ------------------------------------------
  wall('b-main-e', 480, 760, 480, 900, BOTH, 'B Main'),
]

/** Named regions for the callout-names layer and the site filter. */
export const MAP_CALLOUTS: readonly MapCallout[] = [
  { id: 'c-a-site', name: 'A Site', position: { x: 740, y: 210 }, plane: 'ground', site: 'a' },
  { id: 'c-heaven', name: 'Heaven', position: { x: 596, y: 150 }, plane: 'elevated', site: 'a' },
  { id: 'c-a-main', name: 'A Main', position: { x: 800, y: 400 }, plane: 'ground', site: 'a' },
  { id: 'c-tree', name: 'Tree', position: { x: 550, y: 245 }, plane: 'ground', site: 'a' },
  { id: 'c-mid', name: 'Mid', position: { x: 520, y: 530 }, plane: 'ground', site: 'mid' },
  { id: 'c-door', name: 'Door', position: { x: 408, y: 530 }, plane: 'ground', site: 'mid' },
  { id: 'c-market', name: 'Market', position: { x: 300, y: 495 }, plane: 'ground', site: 'mid' },
  { id: 'c-catwalk', name: 'Catwalk', position: { x: 570, y: 455 }, plane: 'elevated', site: 'mid' },
  { id: 'c-b-site', name: 'B Site', position: { x: 250, y: 790 }, plane: 'ground', site: 'b' },
  { id: 'c-b-main', name: 'B Main', position: { x: 440, y: 840 }, plane: 'ground', site: 'b' },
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
    label: 'Heaven OP (elevated)',
    position: { x: 662, y: 188 },
    plane: 'elevated',
    aimAngle: degToRad(62),
    fovDeg: 55,
    range: 430,
  },
  {
    id: 'op-a-main',
    label: 'A Main OP',
    position: { x: 800, y: 438 },
    plane: 'ground',
    aimAngle: degToRad(218),
    fovDeg: 50,
    range: 400,
  },
  {
    id: 'op-mid',
    label: 'Mid OP',
    position: { x: 600, y: 532 },
    plane: 'ground',
    aimAngle: degToRad(180),
    fovDeg: 45,
    range: 400,
  },
  {
    id: 'op-b-site',
    label: 'B Site Anchor',
    position: { x: 300, y: 795 },
    plane: 'ground',
    aimAngle: degToRad(5),
    fovDeg: 52,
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
      'Attack-side A hit into a Heaven Operator. Shows the elevated-angle ' +
      'honesty warning: the ground smoke does NOT block Heaven.',
    side: 'attack',
    site: 'a',
    operators: [opById('op-heaven'), opById('op-a-main')],
    utilities: [
      {
        id: 'u-a-smoke-1',
        kind: 'smoke',
        center: { x: 742, y: 330 },
        radius: 78,
        plane: 'ground',
        locked: false,
      },
      {
        id: 'u-a-smoke-2',
        kind: 'smoke',
        center: { x: 640, y: 300 },
        radius: 72,
        plane: 'ground',
        locked: false,
      },
      {
        id: 'u-a-recon',
        kind: 'recon',
        center: { x: 700, y: 390 },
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
      'Mid take through Door and Market against a Mid Operator holding the ' +
      'corridor.',
    side: 'attack',
    site: 'mid',
    operators: [opById('op-mid')],
    utilities: [
      {
        id: 'u-mid-smoke-1',
        kind: 'smoke',
        center: { x: 528, y: 530 },
        radius: 80,
        plane: 'ground',
        locked: false,
      },
      {
        id: 'u-mid-flash',
        kind: 'flash',
        center: { x: 470, y: 480 },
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
      'Defense-side B default set-up with the site anchor holding the main ' +
      'entry angle.',
    side: 'defense',
    site: 'b',
    operators: [opById('op-b-site')],
    utilities: [
      {
        id: 'u-b-smoke-1',
        kind: 'smoke',
        center: { x: 452, y: 800 },
        radius: 82,
        plane: 'ground',
        locked: false,
      },
      {
        id: 'u-b-recon',
        kind: 'recon',
        center: { x: 360, y: 760 },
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
  x: number,
  y: number,
  viewDeg: number,
  speed: number,
  plane: HistoricalCastEvent['plane'],
  playerId: string,
): HistoricalCastEvent {
  return {
    id,
    roundId,
    ability,
    castPosition: { x, y },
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
    'Buys the Operator early and holds long angles aggressively. Tends to ' +
    're-peek through utility rather than give up the angle.',
  players: [
    {
      id: 'smpl-a1',
      handle: 'SMPL-A1',
      role: 'Operator',
      opBuyRate: 0.78,
      opBuyRounds: 41,
      favoriteSpots: [
        { x: 662, y: 188 },
        { x: 800, y: 438 },
        { x: 600, y: 532 },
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
        { x: 742, y: 330 },
        { x: 550, y: 245 },
      ],
      reactions: reactions('a2', 3, 4, 2),
    },
    {
      id: 'smpl-a3',
      handle: 'SMPL-A3',
      role: 'Controller',
      opBuyRate: 0.05,
      opBuyRounds: 28,
      favoriteSpots: [{ x: 520, y: 530 }],
      // n = 5 -> estimate shown, but tagged "Low sample".
      reactions: reactions('a3', 2, 2, 1),
    },
  ],
  castEvents: [
    cast('a-evt-1', 'a-r0', 'smoke', 700, 360, 300, 0, 'ground', 'smpl-a1'),
    cast('a-evt-2', 'a-r1', 'smoke', 648, 332, 285, 120, 'ground', 'smpl-a2'),
    cast('a-evt-3', 'a-r2', 'flash', 612, 420, 20, 180, 'ground', 'smpl-a2'),
    cast('a-evt-4', 'a-r3', 'recon', 690, 400, 330, 0, 'ground', 'smpl-a1'),
    cast('a-evt-5', 'a-r4', 'smoke', 660, 196, 70, 0, 'elevated', 'smpl-a1'),
    cast('a-evt-6', 'a-r5', 'flash', 540, 500, 190, 150, 'ground', 'smpl-a3'),
  ],
}

export const SAMPLE_TEAM_B: SampleTeam = {
  id: 'team-b',
  name: 'Sample Team B - Passive Anchor',
  playstyle:
    'Anchors sites and plays for information. Gives up contested angles ' +
    'early and rotates rather than duelling through smoke.',
  players: [
    {
      id: 'smpl-b1',
      handle: 'SMPL-B1',
      role: 'Operator',
      opBuyRate: 0.64,
      opBuyRounds: 37,
      favoriteSpots: [
        { x: 300, y: 795 },
        { x: 452, y: 800 },
        { x: 360, y: 760 },
      ],
      reactions: reactions('b1', 7, 3, 1),
    },
    {
      id: 'smpl-b2',
      handle: 'SMPL-B2',
      role: 'Sentinel',
      opBuyRate: 0.08,
      opBuyRounds: 31,
      favoriteSpots: [{ x: 250, y: 790 }],
      // n = 4 -> estimate shown, tagged "Low sample".
      reactions: reactions('b2', 2, 1, 1),
    },
    {
      id: 'smpl-b3',
      handle: 'SMPL-B3',
      role: 'Flex (sub)',
      opBuyRate: 0.21,
      opBuyRounds: 12,
      favoriteSpots: [{ x: 440, y: 840 }],
      // ===================================================================
      // n = 2 -> DELIBERATE SPARSE CASE. Below INSUFFICIENT_DATA_THRESHOLD,
      // so the UI must render "Insufficient data" and NO probability bars.
      // Select SMPL-B3 in the OP Profiler to demo this to judges.
      // ===================================================================
      reactions: reactions('b3', 1, 1, 0),
    },
  ],
  castEvents: [
    cast('b-evt-1', 'b-r0', 'smoke', 440, 800, 180, 0, 'ground', 'smpl-b1'),
    cast('b-evt-2', 'b-r1', 'recon', 356, 752, 200, 110, 'ground', 'smpl-b1'),
    cast('b-evt-3', 'b-r2', 'smoke', 300, 720, 150, 0, 'ground', 'smpl-b2'),
    cast('b-evt-4', 'b-r3', 'flash', 470, 820, 195, 165, 'ground', 'smpl-b3'),
    cast('b-evt-5', 'b-r4', 'smoke', 262, 782, 10, 0, 'ground', 'smpl-b2'),
  ],
}

export const SAMPLE_TEAMS: readonly SampleTeam[] = [SAMPLE_TEAM_A, SAMPLE_TEAM_B]

/** Headline describing the built-in dataset, shown in the Data Source badge. */
export const SAMPLE_DATA_LABEL = 'Sample Data (synthetic)'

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
      'Reset. We are feeding the OP in A Main. Double smoke Heaven and A Main ' +
      'on my count, dart first, then five-man fast through Tree. Do not dry ' +
      'peek that angle - we walk in behind the smokes.',
    checklist: [
      'Dart lands BEFORE the smokes drop',
      'Two players tap Heaven, do not stare A Main',
      'Entry goes on "three" - no early peeks',
    ],
    routeArrow: [
      { x: 820, y: 520 },
      { x: 720, y: 250 },
    ],
    utilityMarks: [
      { x: 742, y: 330 },
      { x: 640, y: 300 },
    ],
    warningMark: { x: 662, y: 188 },
    warningLabel: 'Heaven OP - smoke on the ground does NOT block this angle',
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
      'They are pushing out early every round. Default up, two Mid, two A ' +
      'Main, one lurk B. Bait the push with a flash, trade immediately, then ' +
      'we play the man advantage. Nobody dies first.',
    checklist: [
      'Flash out Mid before anyone steps out',
      'Trade partner within one second',
      'Call the rotate the moment we get a pick',
    ],
    routeArrow: [
      { x: 300, y: 520 },
      { x: 560, y: 530 },
    ],
    utilityMarks: [
      { x: 470, y: 480 },
      { x: 528, y: 530 },
    ],
    warningMark: { x: 600, y: 532 },
    warningLabel: 'Mid OP holds the corridor - clear it before crossing',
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
      'Our util is going too early and they just wait it out. Mid split this ' +
      'round. Take Market and Door first, hold util until we have Catwalk, ' +
      'then hit A from two sides on the same count.',
    checklist: [
      'No utility until Catwalk is ours',
      'Market and Door cleared before the split',
      'Both groups hit on the same count',
    ],
    routeArrow: [
      { x: 300, y: 495 },
      { x: 620, y: 300 },
    ],
    utilityMarks: [
      { x: 528, y: 530 },
      { x: 640, y: 300 },
    ],
    warningMark: { x: 570, y: 455 },
    warningLabel: 'Catwalk is elevated - ground smoke will not cover it',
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
      'Stop retaking into their crossfire. We hit B fast this round, full ' +
      'util, all five. Smoke B Main, dart deep, and we plant default so the ' +
      'post-plant is on our terms.',
    checklist: [
      'All five commit - no lurk this round',
      'Dart before entry, smoke covers B Main',
      'Default plant, then hold from the boxes',
    ],
    routeArrow: [
      { x: 470, y: 900 },
      { x: 260, y: 780 },
    ],
    utilityMarks: [
      { x: 452, y: 800 },
      { x: 360, y: 760 },
    ],
    warningMark: { x: 300, y: 795 },
    warningLabel: 'Site anchor holds the entry - dart it before you enter',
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
      'They are hunting our anchors. Play off the site this round, nobody ' +
      'holds a long angle alone. Give up Main, hold from the boxes, and we ' +
      'retake together with full util.',
    checklist: [
      'No solo long angles - pair up',
      'Give Main, hold the boxes',
      'Retake on the call, not on instinct',
    ],
    routeArrow: [
      { x: 260, y: 700 },
      { x: 250, y: 820 },
    ],
    utilityMarks: [
      { x: 452, y: 800 },
      { x: 300, y: 720 },
    ],
    warningMark: { x: 440, y: 840 },
    warningLabel: 'Entry angle - do not hold it without a trade partner',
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
      'They keep splitting us through Mid. Contest Mid early with two, flash ' +
      'and fall back the moment you see a split. Rotate short, not long - we ' +
      'want the crossfire set before they arrive.',
    checklist: [
      'Two contest Mid, fall back on contact',
      'Rotate short, keep the crossfire',
      'Call the split direction loudly',
    ],
    routeArrow: [
      { x: 560, y: 530 },
      { x: 408, y: 530 },
    ],
    utilityMarks: [
      { x: 528, y: 530 },
      { x: 470, y: 480 },
    ],
    warningMark: { x: 570, y: 455 },
    warningLabel: 'Catwalk is elevated - a ground smoke leaves it open',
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
      'Our util is burning with no value. Hold it this round. Let them walk ' +
      'in, use nothing until they commit, then dump everything and push out ' +
      'together for the trade.',
    checklist: [
      'Zero utility until they commit',
      'Dump on the commit, all at once',
      'Push out together or not at all',
    ],
    routeArrow: [
      { x: 250, y: 790 },
      { x: 420, y: 800 },
    ],
    utilityMarks: [
      { x: 360, y: 760 },
      { x: 452, y: 800 },
    ],
    warningMark: { x: 480, y: 820 },
    warningLabel: 'Do not push before the trade is set',
    utilityLabels: ['1 · DART', '2 · SMOKE'],
    warningLabelShort: '✕ HOLD UTIL',
    siteLabel: 'ASCENT · B SITE',
  },
  {
    id: 'co-8',
    side: 'defense',
    lossReason: 'retake-failed',
    adjustment: 'default-bait',
    script:
      'Retakes are failing because we go one by one. This round we stack the ' +
      'retake: smoke the plant, flash over, and all four enter on the same ' +
      'count. The lurk watches flank only.',
    checklist: [
      'Smoke the spike before anyone enters',
      'All four on the same count',
      'Lurk holds flank, does not join',
    ],
    routeArrow: [
      { x: 380, y: 700 },
      { x: 250, y: 800 },
    ],
    utilityMarks: [
      { x: 300, y: 720 },
      { x: 360, y: 760 },
    ],
    warningMark: { x: 380, y: 880 },
    warningLabel: 'Flank watch - this is where the retake gets broken',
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
      matchNote: 'Exact match for side, loss reason and adjustment.',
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
        'Closest match on side and loss reason; the adjustment differs - ' +
        'adapt the util call to your plan.',
    }
  }

  const sameSide = CALLOUT_SCRIPTS.find((c) => c.side === side)
  if (sameSide !== undefined) {
    return {
      script: sameSide,
      quality: 'partial',
      matchNote:
        'Closest match on side only - treat this as a starting point, not a ' +
        'scripted answer.',
    }
  }

  // CALLOUT_SCRIPTS is non-empty, so this is unreachable in practice.
  const first = CALLOUT_SCRIPTS[0]!
  return {
    script: first,
    quality: 'fallback',
    matchNote: 'No authored script matches this combination.',
  }
}

/** Human labels for the Timeout trigger bar. */
export const LOSS_REASON_LABELS = {
  'picked-by-op': 'Picked by OP',
  'aggro-push': 'Aggro Push',
  'utility-stalled': 'Utility Stalled',
  'retake-failed': 'Retake Failed',
} as const

export const ADJUSTMENT_LABELS = {
  'fast-execute': 'Fast Execute',
  'default-bait': 'Default & Bait',
  'mid-split': 'Mid Split',
} as const

/* ---------------------------------------------------------------------------
 * Blueprint map regions
 *
 * ORIGINAL SCHEMATIC. These are plain axis-aligned rooms that give the map a
 * readable floor plan instead of bare lines on black. They are hand-authored
 * blocks in our own 1000x1000 space - not traced from, derived from, or
 * measured against any Riot map art.
 * ------------------------------------------------------------------------ */

/** What a region means, which drives how it is painted. */
export type RegionKind = 'floor' | 'elevated' | 'plant'

export interface MapRegion {
  readonly id: string
  readonly name: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly kind: RegionKind
  /** Where the caption sits relative to the block. */
  readonly labelAt?: 'top' | 'center' | 'bottom'
}

export const MAP_REGIONS: readonly MapRegion[] = [
  // --- A side -----------------------------------------------------------
  { id: 'r-a-site', name: 'A SITE', x: 624, y: 124, w: 232, h: 172, kind: 'floor', labelAt: 'top' },
  { id: 'r-a-plant', name: 'A', x: 690, y: 170, w: 120, h: 92, kind: 'plant', labelAt: 'center' },
  { id: 'r-a-main', name: 'A MAIN', x: 706, y: 300, w: 150, h: 166, kind: 'floor', labelAt: 'bottom' },
  { id: 'r-heaven', name: 'HEAVEN', x: 628, y: 128, w: 112, h: 112, kind: 'elevated', labelAt: 'top' },
  { id: 'r-tree', name: 'TREE', x: 512, y: 196, w: 76, h: 98, kind: 'floor', labelAt: 'center' },

  // --- Mid ---------------------------------------------------------------
  { id: 'r-mid', name: 'MID', x: 434, y: 424, w: 182, h: 212, kind: 'floor', labelAt: 'top' },
  { id: 'r-door', name: 'DOOR', x: 396, y: 500, w: 38, h: 60, kind: 'floor', labelAt: 'center' },
  { id: 'r-market', name: 'MARKET', x: 254, y: 434, w: 142, h: 122, kind: 'floor', labelAt: 'top' },
  { id: 'r-catwalk', name: 'CATWALK', x: 540, y: 428, w: 76, h: 44, kind: 'elevated', labelAt: 'center' },

  // --- B side -------------------------------------------------------------
  { id: 'r-b-site', name: 'B SITE', x: 144, y: 684, w: 232, h: 192, kind: 'floor', labelAt: 'top' },
  { id: 'r-b-plant', name: 'B', x: 200, y: 740, w: 118, h: 90, kind: 'plant', labelAt: 'center' },
  { id: 'r-b-main', name: 'B MAIN', x: 380, y: 762, w: 98, h: 136, kind: 'floor', labelAt: 'bottom' },

  // --- Connectors ----------------------------------------------------------
  { id: 'r-link-a', name: '', x: 616, y: 300, w: 92, h: 48, kind: 'floor' },
  { id: 'r-link-mid-a', name: '', x: 540, y: 294, w: 48, h: 132, kind: 'floor' },
  { id: 'r-link-b', name: '', x: 300, y: 556, w: 60, h: 130, kind: 'floor' },
  { id: 'r-link-mid-b', name: '', x: 376, y: 636, w: 58, h: 126, kind: 'floor' },
]
