# TIMEOUT — GRID Data Schema Notes

Reference for the `val-ability-supplements` data we import. Mirrors the strict
types in `src/types/tactics.ts` and the wire shapes in `src/data/gridSchema.ts`.

---

## 🚨 LICENCE RULE — NEVER COMMIT GRID DATA

The hackathon dataset is licensed for **local analysis only**. Committing any
dataset file — even a single `.jsonl` — is a licence breach and a
disqualification risk.

`.gitignore` blocks: `stl-hackathon-2026-grid-starter/`, `*.zst`, `*.jsonl`,
`*.parquet`, `*.sqlite`, `*.duckdb`.

`.idea` and `.air` are deliberately **not** ignored — they are required
JetBrains tool evidence. Verify after any `.gitignore` edit:

```sh
git check-ignore .idea .air          # must exit 1 (not ignored)
git check-ignore -v probe.zst        # must exit 0 (ignored)
```

---

## 1. Dataset shape (confirmed)

Source: `cloud9esports/stl-hackathon-2026-grid-starter`

| Fact | Value |
| --- | --- |
| Series | 857 VALORANT series |
| Games | 2,081 |
| Window | 2025–2026, incl. Cloud9 VCT Americas & Cloud9 GC |
| Supplements | 856 series carry `val-ability-supplements/{seriesId}.jsonl.zst` |
| Join key | `grid_event_id` === GRID `events[].id` for `player-used-ability` |

## 2. The core data constraint (per @C9 Dhruv B.)

> **GRID and Riot data do NOT provide exact ability landing locations.**
> Only, at the moment of the cast: where the player **stood**, where they
> **looked**, and how they were **moving**.

**Enforced in code, not just documented:**

1. No `landingPosition` field exists anywhere in our types.
2. `validateMatchFile` **rejects** any uploaded row carrying `landing`,
   `landingPosition` or `land_position`. Covered by a test.
3. The UI shows two visually distinct layers that are never conflated:
   - **Historical Cast Origin + Aim Cone** — real, measured.
   - **Simulated Landing Zone** — the coach's own what-if, labelled as such.
4. Every derived number ships with its sample size. See §5.

## 3. Supplement row schema

One row of `val-ability-supplements/{seriesId}.jsonl.zst`:

| Field | Type | Notes |
| --- | --- | --- |
| `series_id` | `string` | |
| `game_id` | `string` | Used as our `roundId` grouping key. |
| `grid_event_id` | `string` | **Join key** to GRID `events[].id`. |
| `in_grid` | `boolean` | `false` ⇒ filtered out (rolled-back game). |
| `occurred_at` | ISO-8601 `string` | |
| `player_id` | `string` | **Join by ID, never by broadcast name.** |
| `ability` | `string` | Free text; normalized by `abilityFromSlot`. |
| `slot` | `string` | Q / E / C / X. |
| `interpolated.position` | `{x,y,z}` | **Where the player stood.** |
| `interpolated.view` | `{x,y,z}` | **Where they looked** → `atan2(y,x)` radians. |
| `interpolated.velocity` | `{x,y,z}` | **How they moved** → speed + heading. |
| `interpolated.weight` | `number` | Interpolation lean; a quality signal, *not* a probability. |
| `frame_before` / `frame_after` | `number` | Frames the interpolation sits between. |
| `quality` | `string` | |
| `charges_consumed` | `number` | |

### Official caveats, and where each is handled

| Caveat | Handled in |
| --- | --- |
| Filter `session_valid == true` | `validateMatchFile` rejects `session_valid: false` |
| Ignore rolled-back games (`series-!started-game`) | rows with `in_grid: false` are filtered, counted in `filteredCount` |
| Join teams/players by **ID**, not broadcast name | `player_id` is the only identity key we carry |
| `interpolated.position.z` → elevation | `planeFromZ`, threshold `ELEVATED_Z_THRESHOLD` |

> ⚠️ **`ELEVATED_Z_THRESHOLD = 200` is an ASSUMPTION about vertical units, not
> a measured constant.** It must be re-checked against real supplement rows
> before the elevated layer is trusted on real data. This is the one remaining
> unknown in the import path.

## 4. Elevation — why `plane` exists

Ascent is 3D (Heaven, Tree, Catwalk); our engine is a **2D planar
approximation**. To avoid the most embarrassing wrong answer — a ground-level
smoke appearing to block a Heaven angle — every occluder and observer carries
an `ElevationPlane`.

Rules enforced in `src/engine/raycast.ts`:

- A smoke occludes a ray only when `smoke.plane === ray plane`.
- A `ground` smoke occludes `elevated` **only** when explicitly flagged
  `blocksElevated: true`.
- An `elevated` smoke never occludes the ground plane beneath it.
- When an elevated observer has non-reaching smokes present, the engine raises
  `elevatedAngleUnblockedWarning`, and the UI prints **ANGLE OPEN** on the map
  plus a written warning in Live Sim.

**Naming rule:** the metric is `planarLosBlockedPct` — "planar LOS (2D
approx.)". Never label any output "exact" occlusion, anywhere.

Only **Smoke** occludes. Flash and Recon Dart are coverage aids and are
excluded from the raycast — counting them would inflate the blocked share.

## 5. Honesty rules for every derived number

Implemented in `src/engine/reactionModel.ts`:

| Condition | Behaviour |
| --- | --- |
| always | emit `sampleCount` (n) beside the estimate |
| `n < 8` | `lowSample: true` — UI shows a **Low sample** pill |
| `n < 3` | `insufficientData: true` **and** `probability: null` — UI shows **Insufficient data**, never a bar |

`OCCLUSION_SENSITIVITY` is a **hand-set prior, not a fitted model**, and every
`evidenceNote` says so along with the raw counts.

Sample player **`SMPL-B3` ships with n = 2 on purpose** so the refusal state is
demonstrable live: OP Profiler → select SMPL-B3.

## 6. Out of MVP scope (do not implement)

Molt/Delay · Match Insights tab · Sound toggle · Auto-Switch Plan B.

Drawing on the map and share links were on this list. The Agent tactics screen has
both now.
