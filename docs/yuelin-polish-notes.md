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

### Map surfaces
| Token | Default | Used for |
| --- | --- | --- |
| `--bp-bg` | `#101c2e` | Map backdrop and text halos |
| `--bp-bg-2` | `#14243a` | Centre of the backdrop |
| `--bp-grid` | `#172840` | Fine grid |
| `--bp-grid-major` | `#1b2d4d` | Heavy grid |
| `--bp-floor` | `#6b5646` | Floor |
| `--bp-edge` | `#33261d` | Lower edge of the floor |
| `--bp-wall-top` | `#f3dcc2` | Wall lines |
| `--bp-label` | `#f4efe8` | Callout names |
| `--bp-elevated` | `#d3c4ff` | Raised places and ELEV tags |
| `--bp-plant` | `#ffffff` | Plant sites |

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

### `BlueprintLayers.tsx`
| Component | Renders |
| --- | --- |
| `BlueprintDefs` | All gradients/patterns: `-bg`, `-grid`, `-grid-major`, `-smoke`, `-flash`, `-cone`, `-glow` |
| `BlueprintBackground` | Base gradient + both grid layers |
| `BlueprintRegions` | Playable floor and plant sites |
| `BlueprintWalls` | The drawn lines. `emphasize` marks the ones that block sight, dashed when only at ground level |
| `BlueprintCallouts` | Callout names from `MAP_CALLOUTS`, with `paintOrder="stroke"` halos |
| `UtilityGraphic` | Smoke (swirl + rotating dashed rim), Recon (sonar pulse rings), Flash (burst + spokes) |

Map geometry is data, not markup: `src/data/maps/ascentGeometry.ts`, generated
by `scripts/build_map_geometry.py`. Callouts are `MAP_CALLOUTS` in
`src/data/sampleData.ts`.

### `PlayerTokens.tsx`
`TOKEN_R` (15) sets token size. Classes: `.token`, `.token--dim` (the nine
non-Operator players when focus mode is on), `.token--focus`, `.token__halo`
(pulsing ring on the active Operator).

Player paths are `ROSTER` in `src/data/roster.ts`. `roster.test.ts` checks that
nobody leaves the floor or walks through a wall.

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
the slate floor, and the `--bp-elevated` callouts.

### b. Icon stroke weights
`lucide-react` renders at `strokeWidth={2}` and sits slightly light against the
650-weight panel type. Try `2.25` on top-bar and left-panel icons.

### c. Map art enrichment (time-boxed)
Change styles in `BlueprintLayers.tsx`; don't hand-edit the generated geometry.
**Keep the 1000×1000 space** and
**keep `blocks: ['ground']` vs `['ground','elevated']`** — that distinction is
load-bearing, not decorative, and the elevation-honesty tests depend on it.
The map is adapted from Icarus (Apache-2.0): keep `NOTICE` and the credit in the
README, and don't add in-game images. Run `npm test` after any geometry change.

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

- ✅ The hand-drawn map is replaced by the real Ascent floor plan
- ✅ The edge of the floor blocks sight, so no sightline leaves the map
- ✅ Full 5v5: ten original circular role tokens with radar view cones,
  plus a focus toggle that dims the nine non-Operator players
- ✅ Round scrubber with play/pause, 0.5×/1× speed, four phase segments and
  tick markers; player positions interpolate deterministically from it
- ✅ Top-centre score / phase chip
- ✅ Timeout map uses the same map, crop and markers
