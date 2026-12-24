# TIMEOUT

**Pre-match "what-if" tactical sandbox + a one-click 60-second Timeout HUD for VALORANT coaches.**

Built for the **Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026** — Category 1:
VALORANT & Game Changers Tactical Scouting, Utility Placement & Operator Profiler.

🔗 **Live demo:** https://timeout-ywjweuwysq-as.a.run.app

📺 **Demo video:** `<!-- TODO: paste YouTube URL here before submission -->`

🤖 **AI workflow story:** [`AI_SHOWCASE.md`](./AI_SHOWCASE.md)

---

## The problem

A pro VALORANT coach gets **60 seconds** in a tactical timeout. Not 15 spreadsheet
tabs. Most scouting tools hand you a static dark-mode chart and leave the thinking
to you — at the exact moment you have no time to think.

TIMEOUT is a pre-match sandbox and a match-day HUD that share one engine, plus a
Scout screen built on real pro match data.

### 1. Pre-Match Sandbox — "what if I smoke here?"

A playable 2D line-of-sight sandbox. Drag a smoke and the enemy Operator's
sightline re-clips **live**, at one raycast solve per animation frame. Hold
**Compare** and the unblocked baseline flashes back, so you see exactly what the
utility bought you.

- Real-time 2D raycast occlusion (150 rays, clamped 120–180)
- Drag-and-drop Smoke / Flash / Recon Dart, with resize, lock, elevate, delete, undo
- Historical **Cast Origin + Aim Cone** layer drawn from recorded data
- Live Sim and OP Profiler panels, every number carrying its sample size

### 2. 60-Second Timeout HUD — match day

One click from the sandbox into a zero-scroll, high-contrast screen built to be
read at arm's length under pressure. Three clicks (Side → Loss Reason →
Adjustment) produce a bold route arrow, two numbered utility marks, one warning
X, and a **10-second spoken IGL script** with one-click copy.

---

### 3. Scout: one opponent, read in a minute

Open the app and pick a team, a map and a side. The screen shows what that team
does most, how sure it is, and what Cloud9 can do about it. No typing, no chat.

| The category asks for | Where it is |
| --- | --- |
| Where abilities are used, traps first | Heatmap and spot list: Traps, Recon, Smokes, Stall, Flashes |
| Operator and Odin: who, how often, where, when | Has it, has it when they can pay, wins with and without, changes hands, usual place and "far forward" for each part of the round |
| Filters | Team, map, side, player, agent, skill, weapon, time in the round, and patch or line-up |
| Density and hard numbers | Light to dark heat, plus `47/69` on the map |
| Evidence | Every card shows rounds out of rounds and a Good data / Some data / Few rounds label |
| Anti-strats | "What Cloud9 can do": a pro spot that aims at the trap or Operator, opened on the tactics map, and the sites where they win fewest rounds after a plant |
| Self-scouting | Pick **Cloud9** or **Cloud9 GC** to see what others can read in us |

Two examples from the data:

- **Leviatán, Haven defense:** tex places Cypher's Trapwire from C Garage in **47 of 69 rounds (68%)**.
- **G2, Lotus defense:** JAWGEMO holds the Operator at A Main in **10 of 27 rounds (37%)** in the first 20 s,
  and in **0 of 21** at 20-40 s.

How it is counted (`scripts/build_scout.py`):

- Rounds, not casts. Two trapwires at one place in one round count once.
- A place is where the player **stood**. GRID has no landing location, so we don't show one.
- Before the round, only the last placement counts, because traps get picked up and moved.
- The Operator and Odin are read when the barriers drop. The feed has no gun pick-ups during the round.
- "Far forward" means closer to the enemy than two in three pro holders of that gun at that time.
- A spot needs 2 or more rounds, a patch or line-up 3 or more maps, a team 4 or more maps on that map.
- VCT data ends in August 2025. Game Changers data runs into 2026. It is the hackathon's GRID data for 7 maps and 53 teams.

The same data is part of the **Agent tactics** timeline. Pick an enemy team or Cloud9 and one of its rosters, and each
phase of the round shows where they stand (`scripts/build_proplay.py`), which skills they use from where, and what to
do about it. The enemy places, the heatmap and the numbers can each be switched off. The drawing tools there have line
colors, `Ctrl+Z`, and enemy smoke, fire, flash, stun, slow and wall marks. Those marks are the coach's own what-if, not
match data.

---

### 4. Teams: every roster they used

Pick a team to see each five players it used: on which maps, against whom, in which leagues, and how many maps
they won. The most used roster comes first. Filter by Cloud9 or other teams, league, map, win rate and recent rosters.

How it is counted (`scripts/extract_rounds.py`, then `scripts/build_teams.py`):

- Real matches from the hackathon's GRID data. Maps that GRID marks as not valid are left out.
- Wins count maps, not matches. A roster is the five players on the server, so one stand-in makes a new roster.
- A team needs 4 or more maps. A roster with 1 or 2 maps lists where it played without splitting the wins.
- League dates are the first and last match day in the data, in UTC.
- Only totals are in the app: no match list, scores or match dates.

---

### 5. Lost matches: why Cloud9 lost, and what to change

**Sandbox → Lost matches** lists every map Cloud9 (22) and Cloud9 GC (11) lost in the hackathon data.
Pick one to see the score, both line-ups, where Cloud9 players died, and why it was lost.
**Smoke practice** beside it is the line-of-sight sandbox from section 1.

- **Why we lost** compares 11 things, such as rounds won after the plant, with all teams of the same league.
  The red number is the gap in rounds. A missed first kill or plant counts as part of a round, by how
  much it usually changes the result. Reasons overlap, so the numbers don't add up to the score.
- Every reason shows its count. Under 8 is marked **Low sample**, under 3 is not used as a reason.
- **How to fix it** has two general steps, plus pro spots for that side, site and part of the round.
- Deaths go to the closest named place. A place with one death is left out.
- Draw on the map with the same tools as Agent tactics. Each map and side keeps its own drawing.
- Single matches are **not in this repository**. The browser reads them from the hackathon's own
  [data repository](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter) when you open one (about
  1 MB each, `src/data/lossFeed.ts`). So this screen needs internet.
- What teams usually do is a total over all maps, built with `scripts/extract_losses.py` (local only) and `scripts/build_losses.py`.
- Some plants in the data have no position. When too many of a map's plants lack one, no weak site is named.

---

## Engineering honesty notes

These are the decisions we are proudest of, and the ones most likely to be probed
in judging. We would rather be correct than impressive.

### 1. GRID records cast origin — **not** where the ability landed

GRID and Riot data provide, at the moment an ability is cast: where the player
**stood** (`interpolated.position`), where they **looked** (`interpolated.view`),
and how they **moved** (`interpolated.velocity`). They do **not** provide the
ability's landing location.

So TIMEOUT keeps two layers visually and conceptually separate:

| Layer | What it is |
| --- | --- |
| **Historical Cast Origin + Aim Cone** | Real recorded data. Where they threw from, and which way they faced. |
| **Simulated Landing Zone** | *Your* hypothesis, placed by hand in the sandbox. Labelled as a simulation. |

This is enforced in code, not just documented: no `landingPosition` field exists
in our types, and `validateMatchFile` **rejects any uploaded row** carrying
`landing`, `landingPosition` or `land_position`. There is a test for it.

### 2. The LOS solver is a 2D planar approximation — and says so

VALORANT is 3D. Ascent has Heaven, Catwalk and a raised Tree platform. Our engine
is planar, so we model elevation as two discrete planes (`ground` | `elevated`)
rather than pretending to a continuous Z solve.

The rule that matters: **a ground-level smoke does not block a Heaven angle.**

- A smoke occludes a ray only when `smoke.plane === ray plane`
- A `ground` smoke reaches `elevated` only when explicitly flagged `blocksElevated`
- An `elevated` smoke never fills the ground plane beneath it
- When an elevated observer has smokes that do not reach it, the engine raises
  `elevatedAngleUnblockedWarning` — the map prints **ANGLE OPEN** and Live Sim
  explains why, in words

The metric is named **`planarLosBlockedPct`** and is surfaced as
**"LOS Blocked · 2D approx."**. We never call it exact occlusion, anywhere.

Also: **only Smoke occludes.** Flash and Recon Dart are drawn as coverage aids and
are excluded from the raycast — counting them would inflate the blocked share.

### 3. Sample sizes are shown, and we refuse to guess

Every percentage in the app ships with its `n`. Thresholds are enforced in
`src/engine/reactionModel.ts`:

| Condition | Behaviour |
| --- | --- |
| always | `sampleCount` (**n=**) is rendered next to the number |
| `n < 8` | **Low sample** badge — shown, but visibly tagged |
| `n < 3` | **Insufficient data** — `probability` is `null` and **no bar is drawn** |

A tool that says "not enough rounds" is worth more to a coach than one that always
produces a confident-looking bar. Sample player **`SMPL-B3` ships with n = 2 on
purpose** so you can see the refusal state live: *OP Profiler → SMPL-B3*.

The occlusion adjustment (`OCCLUSION_SENSITIVITY`) is a **hand-set prior, not a
fitted model**, and every Evidence note says so alongside the raw counts.

### 4. Known assumption: `ELEVATED_Z_THRESHOLD = 200`

We map `interpolated.position.z` onto our two planes at a Z of 200. **This is an
assumption about the dataset's vertical units, not a measured constant.** It must
be re-checked against real supplement rows before the elevated layer is trusted on
live GRID data. It is flagged in code and in [`docs/schema-notes.md`](./docs/schema-notes.md).

### 5. Accessibility

Severity runs **cyan → yellow → magenta**, never red/green, so it survives
deuteranopia and protanopia. Colour is never the only channel: every state also
carries an icon, a text label, or a dashed/solid stroke change. Half-height walls
are dashed, elevated utility is dashed, and the warning mark is a shape.

---

## Data & licence compliance

**No GRID dataset file is committed to this repository, ever.** The hackathon data
is licensed for local analysis only. `.gitignore` blocks
`stl-hackathon-2026-grid-starter/`, `*.zst`, `*.jsonl`, `*.parquet`, `*.sqlite`
and `*.duckdb`. Verified clean across the full git history.

Where the map, icons and sample data come from:

- The Ascent floor plan and walls are **adapted from
  [Icarus](https://github.com/SunkenInTime/icarus)** (Apache-2.0, Copyright 2026
  Dara Adedeji). See [`NOTICE`](./NOTICE). They are vectors in a 1000×1000
  space, calibrated so GRID positions can be plotted with `gridToMap`. The map
  design belongs to Riot Games. Agent and ability pictures also belong to Riot
  Games. See [`NOTICE`](./NOTICE).
- Icons are [lucide-react](https://lucide.dev/) (ISC).
- **Smoke practice (in Sandbox) and Timeout** use **synthetic** match data, labelled `Sample Team A/B` with
  `SMPL-*` handles so it cannot be mistaken for real match data.
- **Scout, Agent tactics and Teams** use totals counted from the hackathon's GRID data.
  They hold no match, round, exact time or exact position.
- **Lost matches (in Sandbox)** ships only totals: league averages, and all lost maps of each Cloud9 team added up.
  Single matches are read from the hackathon's data repository while the app runs, and are not saved.

Our code is licensed **MIT** — see [`LICENSE`](./LICENSE). The adapted map data
stays under Apache-2.0 — see [`LICENSES/Apache-2.0.txt`](./LICENSES/Apache-2.0.txt).

TIMEOUT isn't endorsed by Riot Games and doesn't reflect the views or opinions
of Riot Games or anyone officially involved in producing or managing Riot Games
properties. Riot Games and all associated properties are trademarks or
registered trademarks of Riot Games, Inc.

---

## Local setup

Requires Node 20+.

```sh
npm install     # install dependencies
npm run dev     # dev server at http://localhost:5173
npm test        # Vitest suite
npm run lint    # ESLint
npm run build   # tsc -b && vite build
```

To put it online, see [`docs/deploy.md`](./docs/deploy.md).

### Project layout

```
src/
  engine/      pure TypeScript - raycast + reaction model, ZERO React imports
  data/        GRID schema + validation, map geometry, sample data
  types/       strict shared domain types
  hooks/       viewport, sandbox state + undo, 60s clock, rAF throttle, toast
  components/  TopBar, sandbox/, timeout/, modals/, common/
  styles/      design tokens, layout, components, timeout HUD
docs/          schema notes, polish notes
```

`src/engine/` is deliberately free of React, DOM and I/O, so the maths stays
unit-testable and could move to a worker unchanged.

---

## JetBrains Tools Disclosure

Per the hackathon rules, here is exactly which JetBrains tools were used, and how.

| Tool | How it was used |
| --- | --- |
| **WebStorm** | Primary IDE for the whole build: all TypeScript authoring and refactoring, the integrated terminal for `npm test` / `npm run build`, and Git operations. Memory ceiling raised to 4–6 GB for comfortable indexing. Configuration is committed under `.idea/`. |
| **JetBrains Air** | The AI-assisted coding surface, connected to our own Claude Code subscription. Air drove the contract-first workflow described in [`AI_SHOWCASE.md`](./AI_SHOWCASE.md): strict type contracts and Vitest edge cases written *before* the implementation, then the engine, then the UI. Air's IDE Browser was used for live smoke-testing against the running dev server. |
| **Junie** | **Not used.** Our JetBrains AI Ultimate licence remained blocked during the build window. Per the official FAQ (points 9 & 16) this is fully permitted with no penalty, so we used WebStorm + Air with our own AI subscription instead. We disclose this rather than imply coverage we did not have. |

`.idea/` is intentionally **tracked** in this repository as tool evidence.

---

## Intentionally cut from the MVP

Scope discipline was a deliberate strategy: a smaller product that is fully
working and fully honest beats a larger one with dead buttons. Every visible
button in TIMEOUT performs its real state change — there are no mock controls.

| Cut | Reason |
| --- | --- |
| **Molt / Delay utility** | Smoke + Flash + Recon already demonstrate utility placement. A fourth kind added content cost, not insight. |
| **Match Insights tab** | A third right-panel tab nobody reaches in a 2-minute demo. Live Sim + OP Profiler carry the story. |
| **Timeout sound toggle** | Zero judging value; a coach's timer is already audible in the room. |
| **Auto-Switch Plan B** | Doubles the authored callout content for a marginal gain. |
| **Multi-map support in Smoke practice** | One map done honestly, with real elevation handling, beats seven done shallowly. Scout, Agent tactics and Lost matches cover more maps. |

Drawing on the map and plan links were cut from the MVP too. They came back later, on
the Agent tactics screen.

What we spent that time on instead: the elevation-honesty guard, the sample-size
refusal states, the GRID schema validator, and the unit tests.
