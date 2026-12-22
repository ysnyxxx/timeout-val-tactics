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

### Blueprint map surfaces
| Token | Default | Used for |
| --- | --- | --- |
| `--bp-bg` | `#0b1220` | Deepest map base, text halos |
| `--bp-bg-2` | `#0f172a` | Centre of the radial base gradient |
| `--bp-grid` | `#13203a` | 40-unit fine tactical grid |
| `--bp-grid-major` | `#1b2d4d` | 200-unit major grid |
| `--bp-floor` | `#16213a` | Playable floor fill |
| `--bp-floor-hi` | `#1b2942` | Hatch backing on elevated zones |
| `--bp-floor-edge` | `#2a3c5e` | Floor outline |
| `--bp-wall-core` | `#33456a` | Thick wall body (bevel underside) |
| `--bp-wall-top` | `#5a7098` | Wall cap (bevel highlight) |
| `--bp-wall-half` | `#44587d` | Half-height wall cap |
| `--bp-label` | `#8aa0c4` | Region captions |
| `--bp-elevated` | `#a78bfa` | HEAVEN / CATWALK hatch + ELEV tags |
| `--bp-plant` | `#38bdf8` | A/B plant box glow + site badge |

### Severity (deuteranopia-safe — do not introduce green)
`--sev-calm` `#38bdf8` · `--sev-urgent` `#facc15` · `--sev-critical` `#fb4d7d`

### Utility marks
`--map-smoke` · `--map-flash` · `--map-recon` · `--map-sightline` · `--map-cast`

---

## 2. SVG layer names — `src/components/map/BlueprintLayers.tsx`

Shared by **both** the Sandbox canvas and the Timeout map, so a change lands in
both places. Each caller passes an `idPrefix` (`"sbx"` / `"to"`) because SVG
ids are document-global.

| Component | Renders |
| --- | --- |
| `BlueprintDefs` | All gradients/patterns: `-bg`, `-grid`, `-grid-major`, `-hatch`, `-smoke`, `-flash`, `-cone`, `-glow` |
| `BlueprintBackground` | Base gradient + both grid layers |
| `BlueprintRegions` | Floor blocks, hatched elevated zones, glowing dashed plant boxes |
| `BlueprintWalls` | Two-pass bevel: `--bp-wall-core` body + `--bp-wall-top` cap. `emphasize` thickens caps for the Wall Collision layer |
| `BlueprintCallouts` | Region captions, anchored by each block's `labelAt` (`top`/`center`/`bottom`), with `paintOrder="stroke"` halos |
| `UtilityGraphic` | Smoke (swirl + rotating dashed rim), Recon (sonar pulse rings), Flash (burst + spokes) |

Map geometry is data, not markup: `MAP_REGIONS` and `SCHEMATIC_WALLS` in
`src/data/sampleData.ts`.

### Animation classes — `src/styles/components.css`
`.util-g__rim` (26s swirl) · `.util-g__pulse` (2.25s sonar) ·
`.util-g--placed` (420ms snap-in for Auto-Counter) · `.los-baseline` /
`.los-live--compare` (Hold to Compare) · `.to-route` (1.5s flowing arrow).
All are disabled under `prefers-reduced-motion`.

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

## Fixed in Sprint 4 (previously on this list)

- ✅ Blueprint map: slate base, grid, floor blocks, bevelled walls, hatched
  HEAVEN, glowing plant boxes — replaces bare lines on black
- ✅ Region captions anchored to blocks with halos — no more labels on circles
- ✅ Utility graphics upgraded (swirl / sonar / burst)
- ✅ Floating toolbar now prefers **below** the utility and clamps to the
  canvas, so it no longer lands on the Mid / Door captions
- ✅ Right panel decluttered: hero KPI + progress bar, bars carry `n=` only,
  prose moved into the Methodology drawer
- ✅ Timeout map: blueprint layers, `1 · DART` / `2 · SMOKE` / `✕ HEAVEN OP`
  captions, site badge, legend, animated arrow
- ✅ Arrow clipping fixed — the crop now fits the arrowhead overhang and every
  caption via shared `MARK_GEOMETRY`
