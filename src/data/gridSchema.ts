/**
 * TIMEOUT - official GRID `val-ability-supplements` import schema.
 *
 * This module is the ONLY place that knows on-the-wire field names.
 * Everything downstream consumes `src/types/tactics.ts`.
 *
 * SOURCE (confirmed): cloud9esports/stl-hackathon-2026-grid-starter
 *   857 VALORANT series / 2,081 games (2025-2026, incl. Cloud9 VCT Americas
 *   and Cloud9 GC). 856 series carry
 *   `val-ability-supplements/{seriesId}.jsonl.zst`.
 *
 * LICENCE: GRID data is local-analysis only. NEVER commit any dataset file.
 * `.gitignore` blocks *.zst / *.jsonl / *.parquet / *.sqlite / *.duckdb.
 *
 * JOIN KEY: `grid_event_id` === GRID `events[].id` for `player-used-ability`.
 */

import type {
  AbilityKind,
  ElevationPlane,
  HistoricalCastEvent,
  MovementKind,
} from '../types/tactics.ts'

/** 3D vector exactly as it arrives in the supplement JSONL. */
export interface RawVec3 {
  readonly x: number
  readonly y: number
  readonly z: number
}

/**
 * Interpolated player state at the moment of the cast.
 *
 * `weight` describes how much the interpolation leaned on `frame_before` vs
 * `frame_after`; we surface it as a quality signal, never as a probability.
 */
export interface RawInterpolated {
  readonly position: RawVec3
  readonly view: RawVec3
  readonly velocity: RawVec3
  readonly weight: number
}

/**
 * One row of `val-ability-supplements/{seriesId}.jsonl.zst`.
 *
 * NOTE: there is deliberately NO landing-position field, because GRID does not
 * report one. `interpolated.position` is where the player STOOD; `view` is
 * where they LOOKED; `velocity` is how they MOVED. Any landing point shown in
 * TIMEOUT is the coach's own simulation. See `docs/schema-notes.md`.
 */
export interface RawAbilitySupplement {
  readonly series_id: string
  readonly game_id: string
  /** Joins to GRID `events[].id` for `player-used-ability`. */
  readonly grid_event_id: string
  readonly in_grid: boolean
  /** ISO-8601 timestamp. */
  readonly occurred_at: string
  readonly player_id: string
  readonly ability: string
  readonly slot: string
  readonly interpolated: RawInterpolated
  readonly frame_before: number
  readonly frame_after: number
  readonly quality: string
  readonly charges_consumed: number
}

/** Envelope accepted by the Data Source modal upload path. */
export interface RawMatchFile {
  readonly schemaVersion: string
  readonly series_id: string
  readonly game_id: string
  readonly map: string
  /** `session_valid === false` rows MUST be filtered out before use. */
  readonly session_valid: boolean
  readonly supplements: readonly RawAbilitySupplement[]
}

/**
 * Z height at or above which a cast is treated as `elevated`.
 *
 * Ascent-style raised positions (Heaven, Catwalk, Tree platform) sit roughly
 * one storey above the site floor. This threshold is a DOCUMENTED ASSUMPTION
 * about the dataset's vertical units, not a measured constant - re-check it
 * against real supplement rows before trusting the elevated layer.
 */
export const ELEVATED_Z_THRESHOLD = 200

/** Map `interpolated.position.z` onto our two-plane approximation. */
export function planeFromZ(z: number): ElevationPlane {
  return z >= ELEVATED_Z_THRESHOLD ? 'elevated' : 'ground'
}

/** Normalize GRID's free-text `ability` / `slot` onto our MVP ability set. */
export function abilityFromSlot(ability: string, slot: string): AbilityKind {
  const haystack = `${ability} ${slot}`.toLowerCase()
  if (/smoke|cloud|orb|screen|vision/.test(haystack)) return 'smoke'
  if (/flash|blind|stun/.test(haystack)) return 'flash'
  if (/recon|dart|scan|drone|trail|seek/.test(haystack)) return 'recon'
  return 'other'
}

/** Derive a coarse movement state from the interpolated velocity vector. */
export function movementKindFromSpeed(speed: number): MovementKind {
  if (!Number.isFinite(speed)) return 'unknown'
  if (speed < 10) return 'stationary'
  if (speed < 140) return 'walking'
  return 'running'
}

export interface ValidationIssue {
  readonly path: string
  readonly message: string
}

export interface ValidationResult {
  readonly ok: boolean
  readonly issues: readonly ValidationIssue[]
  /** Rows that passed and are safe to use. */
  readonly accepted: readonly RawAbilitySupplement[]
  /** Rows dropped by the `session_valid` / `in_grid` / quality filters. */
  readonly filteredCount: number
  readonly summary: string
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isVec3(value: unknown): value is RawVec3 {
  return (
    isObject(value) &&
    typeof value.x === 'number' &&
    typeof value.y === 'number' &&
    typeof value.z === 'number' &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    Number.isFinite(value.z)
  )
}

/** Validate one supplement row. Returns issues (empty === valid). */
function validateSupplementRow(
  value: unknown,
  index: number,
): ValidationIssue[] {
  const path = `supplements[${index}]`
  if (!isObject(value)) return [{ path, message: 'Row is not an object.' }]

  const issues: ValidationIssue[] = []
  const requiredStrings = [
    'series_id',
    'game_id',
    'grid_event_id',
    'player_id',
    'ability',
    'slot',
  ] as const

  for (const key of requiredStrings) {
    if (typeof value[key] !== 'string' || value[key] === '') {
      issues.push({ path: `${path}.${key}`, message: 'Expected a non-empty string.' })
    }
  }

  if (!isObject(value.interpolated)) {
    issues.push({
      path: `${path}.interpolated`,
      message: 'Missing interpolated player state.',
    })
  } else {
    for (const key of ['position', 'view', 'velocity'] as const) {
      if (!isVec3(value.interpolated[key])) {
        issues.push({
          path: `${path}.interpolated.${key}`,
          message: 'Expected finite {x, y, z} numbers.',
        })
      }
    }
  }

  if ('landing' in value || 'landingPosition' in value || 'land_position' in value) {
    issues.push({
      path: `${path}.landingPosition`,
      message:
        'Landing positions are not part of the GRID schema. Refusing to ' +
        'import fabricated landing data.',
    })
  }

  return issues
}

/**
 * Validate an uploaded GRID-compatible file and return the usable rows.
 *
 * Applies the official caveats:
 *   - `session_valid === false` files are rejected outright,
 *   - rows with `in_grid === false` are filtered out (rolled-back games,
 *     `series-!started-game`),
 *   - rows missing interpolated geometry are filtered out.
 */
export function validateMatchFile(input: unknown): ValidationResult {
  const issues: ValidationIssue[] = []

  if (!isObject(input)) {
    return {
      ok: false,
      issues: [{ path: '$', message: 'File is not a JSON object.' }],
      accepted: [],
      filteredCount: 0,
      summary: 'Invalid file: expected a JSON object at the top level.',
    }
  }

  if (typeof input.map !== 'string' || input.map === '') {
    issues.push({ path: '$.map', message: 'Expected a map name.' })
  }
  if (input.session_valid === false) {
    issues.push({
      path: '$.session_valid',
      message: 'session_valid is false - this session must not be used.',
    })
  }
  if (!Array.isArray(input.supplements)) {
    issues.push({
      path: '$.supplements',
      message: 'Expected an array of ability supplement rows.',
    })
    return {
      ok: false,
      issues,
      accepted: [],
      filteredCount: 0,
      summary: 'Invalid file: $.supplements must be an array.',
    }
  }

  const rows = input.supplements
  const accepted: RawAbilitySupplement[] = []
  let filteredCount = 0

  rows.forEach((row, index) => {
    const rowIssues = validateSupplementRow(row, index)
    if (rowIssues.length > 0) {
      issues.push(...rowIssues)
      filteredCount++
      return
    }
    const typed = row as unknown as RawAbilitySupplement
    if (typed.in_grid === false) {
      filteredCount++
      return
    }
    accepted.push(typed)
  })

  const ok = issues.length === 0 && accepted.length > 0
  const summary = ok
    ? `Accepted ${accepted.length} ability event${accepted.length === 1 ? '' : 's'}` +
      (filteredCount > 0 ? `, filtered ${filteredCount} out-of-grid row(s).` : '.')
    : `Rejected: ${issues.length} schema issue(s) found.` +
      (accepted.length === 0 ? ' No usable rows.' : '')

  return { ok, issues, accepted, filteredCount, summary }
}

/**
 * Convert a validated supplement row into our internal cast event.
 *
 * `viewDirection` is RADIANS (atan2 of the view vector), matching the project
 * angle convention; only `fovDeg` is in degrees.
 */
export function adaptSupplement(
  row: RawAbilitySupplement,
): HistoricalCastEvent {
  const { position, view, velocity } = row.interpolated
  const speed = Math.hypot(velocity.x, velocity.y)

  return {
    id: row.grid_event_id,
    roundId: row.game_id,
    ability: abilityFromSlot(row.ability, row.slot),
    // REAL GRID DATA - where the player stood.
    castPosition: { x: position.x, y: position.y },
    // REAL GRID DATA - where the player looked.
    viewDirection: Math.atan2(view.y, view.x),
    // REAL GRID DATA - how the player moved.
    movement: {
      speed,
      heading: speed < 1e-6 ? null : Math.atan2(velocity.y, velocity.x),
      state: movementKindFromSpeed(speed),
    },
    plane: planeFromZ(position.z),
    playerId: row.player_id,
  }
}

/** A minimal, schema-valid file for the "Download Template JSON" button. */
export function buildTemplateMatchFile(): RawMatchFile {
  return {
    schemaVersion: 'timeout-1.0',
    series_id: 'sample-series-0001',
    game_id: 'sample-game-01',
    map: 'Ascent',
    session_valid: true,
    supplements: [
      {
        series_id: 'sample-series-0001',
        game_id: 'sample-game-01',
        grid_event_id: 'evt-0001',
        in_grid: true,
        occurred_at: '2026-01-02T12:00:00.000Z',
        player_id: 'player-001',
        ability: 'Smoke Orb',
        slot: 'Q',
        interpolated: {
          position: { x: 220, y: 300, z: 0 },
          view: { x: 1, y: 0, z: 0 },
          velocity: { x: 0, y: 0, z: 0 },
          weight: 0.5,
        },
        frame_before: 1200,
        frame_after: 1201,
        quality: 'high',
        charges_consumed: 1,
      },
    ],
  }
}
