# YueLin — Visual Polish Handoff

The app is functionally complete: **95 tests green, ESLint clean, build clean,
zero dead buttons.** Everything below is visual-only and safe to change.

---

## 🚫 Do not change

These carry the project's credibility. Restyle them freely, but never remove,
rename, or re-encode them as colour-only:

- **ANGLE OPEN** on the map, and the "Angle still open" Live Sim warning
- **n=** chip beside every percentage
- **Low sample** pill (`n < 8`) and **Insufficient data** pill (`n < 3`)
- The `--` placeholder where a bar is refused — **never** draw a bar there
- **Exact match / Closest match** badge in the Timeout HUD
- The **"2D approx. · area-based"** line under the hero KPI
- The **ⓘ Methodology & evidence** drawer — it may be restyled or moved, but
  its contents must stay reachable
- `occludes: false` support utility (Dart/Flash) must never be drawn in a way
  that implies it blocks sight

Every severity state keeps **two channels minimum** (colour + icon, text, or
stroke pattern). The palette is cyan → yellow → magenta with no red/green axis.

---

## 1. CSS tokens — `src/styles/theme.css`

All colour lives in `:root`. Change a token and every layer follows.

### Floorplan surfaces
| Token | Default | Used for |
| --- | --- | --- |
| `--fp-void` | `#0b0d10` | Matte void behind the map, and text halos |
| `--fp-floor` | `#4a4f55` | The walkable silhouette fill |
| `--fp-floor-hi` | `#555b62` | Reserved for a lighter floor tier |
| `--fp-edge` | `#c8ced6` | The 1.5-unit perimeter stroke |
| `--fp-cover` | `#6b727b` | Cover-crate outlines |
| `--fp-cover-fill` | `rgba(200,206,214,.08)` | Cover-crate fill |
| `--fp-plant` | `#7f8f6a` | A/B plant-zone dashed outline (muted olive) |
| `--fp-plant-fill` | `rgba(146,163,118,.17)` | Plant-zone fill |
| `--fp-spawn-fill` | `rgba(94,128,132,.15)` | Spawn tint (muted teal) |
| `--fp-elevated` | `#8c9bb5` | HEAVEN / CATWALK hatch + outline |
| `--fp-label` | `#aab3bf` | Area captions |
| `--fp-label-dim` | `#7d858f` | Spawn captions |

### Team tokens
| Token | Default | Used for |
| --- | --- | --- |
| `--team-atk` | `#2dd4bf` | Attacker rings, cones, score chip |
| `--team-def` | `#fb7185` | Defender rings, cones, score chip |

Team is **also** encoded by ring style — attackers solid, defenders dashed —
so the two sides stay separable without colour. Keep that if you retint.

### Severity (deuteranopia-safe — do not introduce green)
`--sev-calm` `#38bdf8` · `--sev-urgent` `#facc15` · `--sev-critical` `#fb4d7d`

---

## 2. SVG layers — `src/components/map/`

Shared by the Sandbox canvas and the Timeout map. Each caller passes an
`idPrefix` (`"sbx"` / `"to"`) because SVG ids are document-global.

### `Floorplan.tsx`
| Component | Renders |
| --- | --- |
| `FloorplanDefs` | Gradients and patterns: `-elev` hatch, `-smoke`, `-flash`, `-cone`, `-atk-cone`, `-def-cone` |
| `FloorplanVoid` | The matte backdrop |
| `FloorplanSurface` | **The unified silhouette.** Painted in two passes — stroke+fill underneath, floor fill on top — so only the outer ~1.5 units of stroke survive. That is what produces one continuous perimeter with no seams across doorways. Do not add a per-rect stroke; it will draw seams. |
| `FloorplanZones` | Plant sites, spawns, hatched elevated shelves |
| `FloorplanCover` | Thin dashed crate outlines |
| `FloorplanLabels` | Callout captions with `paintOrder="stroke"` halos |
| `UtilityGraphic` | Smoke swirl, Recon sonar, Flash burst |

### `PlayerTokens.tsx`
`TOKEN_R` (15) sets token size. Classes: `.token`, `.token--dim` (the nine
non-Operator players when focus mode is on), `.token--focus`, `.token__halo`
(pulsing ring on the active Operator).

### Map data lives in `src/data/floorplan.ts`
`WALKABLE` (rooms), `COVER`, `ZONES`, `FLOOR_LABELS`. **Walls are computed
from `WALKABLE` by `buildFloorplanWalls()`** — there is no second wall list to
keep in sync, and `floorplan.test.ts` asserts no sightline escapes the floor.

> ⚠️ Two rules the tests enforce, so edits fail loudly rather than silently:
> rooms must **overlap** (a shared edge is read as a wall and seals a
> doorway), and captions must not collide.

### Scrubber — `src/components/sandbox/RoundScrubber.tsx`
Classes: `.scrub`, `.scrub__play`, `.scrub__track`, `.scrub__segments`,
`.scrub__seg--setup|dart|smoke|execute`, `.scrub__tick`, `.scrub__head`,
`.scrub__phase`, `.scrub__speed`. The real control is a visually-hidden
`<input type="range">` so keyboard and screen readers work — keep it.
Track geometry comes from `phaseSegments()` / `scrubPct()` in `roster.ts`
(unit-tested to tile the bar exactly).

### Score chip — `src/components/sandbox/ScoreChip.tsx`
Classes `.scorechip*`. It is `pointer-events: none`; keep that or it will
swallow clicks on the canvas beneath it.

---
## 3. Components you can restyle freely

| Component | File |
| --- | --- |
| Hero KPI | `sandbox/LiveSimTab.tsx` → `.hero-kpi*` |
| Methodology drawer | `sandbox/LiveSimTab.tsx` → `.methodology*` |
| Auto-Counter delta pill | `sandbox/AutoCounterPill.tsx` → `.auto-pill*` |
| First-load prompt strip | `sandbox/SandboxView.tsx` → `.canvas-prompt*` |
| Auto-Counter button | `sandbox/LeftPanel.tsx` → `.cta-auto` |
| Timeout site badge + legend | `timeout/TimeoutMode.tsx` → `.to-map__badge`, `.to-map__legend`, `.lg--*` |

---

## 4. Remaining optional work

### a. Deuteranopia simulation pass — *highest value*
The palette is built to be safe but has not been **verified** under simulation.
~30 minutes with Chrome DevTools → Rendering → Emulate vision deficiencies.
Check: Timeout timer phases, the three ranked reaction bars (they also differ
by stripe pattern — confirm it's visible at panel width), the magenta cone over
the slate floor, and the new `--bp-elevated` hatch.

### b. Icon stroke weights
`lucide-react` renders at `strokeWidth={2}` and sits slightly light against the
650-weight panel type. Try `2.25` on top-bar and left-panel icons.

### c. Map art enrichment (time-boxed)
Edit `MAP_REGIONS` / `SCHEMATIC_WALLS` only. **Keep the 1000×1000 space** and
**keep `blocks: ['ground']` vs `['ground','elevated']`** — that distinction is
load-bearing, not decorative, and the elevation-honesty tests depend on it.
**Never trace or import Riot map art**; the README's "zero copyrighted assets"
claim depends on it. Run `npm test` after any geometry change.

### d. Devpost cover image
Suggestion: the Timeout HUD mid-countdown with the cropped blueprint map and
the big callout script.

### e. Demo video (< 2 min)
- **Auto-Counter is the new hero beat.** One click: `0% → 80%`, `Re-peek 57% →
  38% (−19)`, verdict names the landmark. Then `Ctrl+Z` to show it undo cleanly.
- **Hold to Compare** differs on four channels now — hold it twice in the
  0:15–0:45 beat; the magenta ring *is* the occlusion.
- The Timeout map crops to the active play, so it reads at video bitrates.

---

## Fixed in Sprint 5

- ✅ Disconnected boxes and the square outer frame are gone — one unified,
  connected silhouette with a crisp 1.5-unit perimeter
- ✅ Thick rounded pipe walls removed; occluders are now the floor edge
  itself, computed from the silhouette (1:1 with what you can see)
- ✅ HEAVEN/A SITE and MID/CATWALK label collisions fixed, and a test now
  fails if any two captions overlap
- ✅ Full 5v5: ten original circular role tokens with radar view cones,
  plus a focus toggle that dims the nine non-Operator players
- ✅ Round scrubber with play/pause, 0.5×/1× speed, four phase segments and
  tick markers; player positions interpolate deterministically from it
- ✅ Top-centre score / phase chip
- ✅ Timeout map uses the same floorplan, crop and markers
