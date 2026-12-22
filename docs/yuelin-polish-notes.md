# YueLin — Remaining Polish Notes

Everything here is **visual-only and optional**. The app is functionally complete:
66 tests green, ESLint clean, build clean, zero dead buttons.

## 🚫 Do not change

These carry the project's credibility. They may be restyled, but must never be
removed, renamed, or re-encoded as colour-only:

- **ANGLE OPEN** marker on the map, and the "Angle still open" Live Sim warning
- **n=** chip beside every single percentage
- **Low sample** pill (`n < 8`)
- **Insufficient data** pill and the `--` placeholder (`n < 3`) — **never** draw
  a bar in this state
- **Exact match / Closest match** badge in the Timeout HUD
- The **"2D approx."** qualifier under the LOS Blocked KPI
- The Cast Origin vs simulated landing-zone note

Every severity state must keep **two channels minimum** (colour + icon, text, or
stroke pattern). The palette is deliberately cyan → yellow → magenta with no
red/green axis.

---

## 1. Deuteranopia simulation pass — *highest value*

The palette was chosen to be colourblind-safe, but has not been **verified** under
simulation. Worth 30 minutes.

- Run the app through a deuteranopia + protanopia simulator (Figma plugin, Chrome
  DevTools → Rendering → Emulate vision deficiencies, or Stark)
- Check specifically: the Timeout timer phases (cyan → yellow → magenta), the
  three ranked reaction bars, and the magenta sightline against the dark base
- The reaction bars already differ by **stripe pattern** (rank 2 = 45° stripes,
  rank 3 = -45° fine stripes) as well as length — confirm the patterns are
  visible at panel width
- If anything collapses, adjust the token in `src/styles/theme.css` only
  (`--sev-calm`, `--sev-urgent`, `--sev-critical`); everything else inherits

This is a genuine talking point for judging, not just a checkbox.

## 2. Icon stroke weights

`lucide-react` icons render at default stroke width (2) and sit slightly light
against the 650-weight panel type. Try `strokeWidth={2.25}` on the left-panel and
top-bar icons and compare. Purely cosmetic.

## 3. Ascent SVG art upgrade (optional, time-boxed)

`SCHEMATIC_WALLS` in `src/data/sampleData.ts` is an original hand-authored
schematic — deliberately minimal, and **legally safe**. If you want to enrich it:

- Keep the normalized **1000×1000** coordinate space
- Keep the `blocks: ['ground']` vs `['ground', 'elevated']` distinction — it is
  load-bearing, not decorative. Half-height walls are what let a Heaven observer
  see over cover, and the elevation-honesty tests depend on it
- **Never trace or import Riot map art.** The "zero copyrighted assets" claim in
  the README depends on this
- Run `npm test` after any geometry change — `sampleData.test.ts` asserts both
  wall classes exist, no zero-length segments, and that the `A Execute vs OP`
  preset still produces the open-Heaven-angle case

## 4. Devpost cover image

Needs to read at thumbnail size. Suggestion: the Timeout HUD mid-countdown with
the cropped tactical map and the big callout script — it is the most visually
distinctive screen and instantly communicates "60 seconds."

## 5. Demo video edit (< 2 min)

Storyboard is in the planning sheet. Two notes from the build:

- The **Hold to Compare** flash is now much stronger (bright dashed magenta
  baseline, with the still-visible area punched out dark and outlined cyan).
  Hold it twice in the 0:15–0:45 beat — the magenta ring *is* the occlusion
- The Timeout minimal map now crops to the active play (1.8–2.4× linear zoom
  depending on the callout), so it reads clearly at compressed video bitrates

---

## Already fixed in Sprint 3

For reference, these were on the previous polish list and are **done**:

- ✅ KPI labels no longer wrap — now one line each, with the "2D approx."
  qualifier moved to the sub-line and the full wording kept in the `title`
- ✅ Timeout HUD compact breakpoints at `max-height: 760px` and `620px`
- ✅ Timeout minimal map crops dynamically to the route + marks
- ✅ Hold to Compare now differs on four channels (fill, stroke colour, stroke
  width, dash pattern) plus a brief flash, with a `prefers-reduced-motion` guard
