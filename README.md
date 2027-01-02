# TIMEOUT

**Find what the next opponent always does, and leave with a plan to beat it.** For VALORANT coaches.

Built for the **Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026** — Category 1:
VALORANT & Game Changers Tactical Scouting, Utility Placement & Operator Profiler.

🔗 **Live demo:** https://timeout-ywjweuwysq-as.a.run.app

📺 **Demo video:** `<!-- TODO: paste YouTube URL here before submission -->`

🤖 **AI workflow story:** [`AI_SHOWCASE.md`](./AI_SHOWCASE.md)

---

## The problem

Before a match, a VALORANT coach has hours of recordings and tables full of numbers. They show what the other team did.
The coach still has to work out what that means: what we say, who does what, and what we do if it goes wrong.

## What TIMEOUT does

TIMEOUT turns real pro match data into a plan a team can follow. For example:

1. **See the habit.** On Haven defense, Leviatán's most used roster sets a Trapwire from C Garage in **44 of 60 rounds**.
2. **Get the next step.** One card says what to tell the team, which Cloud9 player does what, a Plan B, and how often the habit did *not* happen.
3. **Show the team.** **Show plan** puts it on the full screen. The numbers on the map match the steps.
4. **Learn from a loss.** Open a map Cloud9 lost, go through it round by round, and see what to change. An optional AI coach answers questions about it.

| When | Screen | What it answers |
| --- | --- | --- |
| Before a match | [Agent tactics](#2-agent-tactics-scout-one-opponent-read-in-a-minute) | What do they always do, and how do we beat it? |
| Before a match | [Teams](#3-teams-every-roster-they-used) | Which five players do they use, and on which maps? |
| Any time | [Sandbox](#1-sandbox-a-playground-for-your-own-plans) | What if we try this? |
| After a loss | [Lost matches](#4-lost-matches-why-cloud9-lost-and-what-to-change), in Sandbox | Why did we lose, and what do we change? |

Every habit shows how many rounds it comes from. With too little data, the app says so and doesn't guess.

The first visit opens a short guide that lights up each part of the app, one step at a time. It can be skipped, and the **?** button at the
top plays it again. Its AI steps open a sample lost match, ask the AI nothing, and show only where the AI is turned on.
The steps are in `src/components/guide/steps.ts`; each one points at a part with a `data-guide` name.

### 1. Sandbox: a playground for your own plans

An open map to try things on. Nothing on it is a recommendation.

- Pick any of the 12 maps and a side.
- Put any agent on the map for your team or the enemy: click it, then the map, or drag it there.
- Click a skill to see how far it goes. Walls stop it where they do in the game. The map is flat, so heights are not counted.
- Draw arrows, kills and enemy skills with the same tools as Agent tactics. Ctrl+Z goes back a step.
- **Clutch** sets up a last-player round, 1v1 to 1v5. You put your last player and the enemies down yourself: the app
  doesn't guess where they stand, because that changes too much from clutch to clutch.
- Each map keeps its own board in your browser.
- Layers turn on and off: **My plan**, **Place names**, **Borders**, **Hints** and **Lost matches**
  ([what it shows](#4-lost-matches-why-cloud9-lost-and-what-to-change)).

### 2. Agent tactics: scout one opponent, read in a minute

In **Agent tactics**, pick a map, a side and an enemy team. The round timeline shows what that team
does most, how sure it is, and what Cloud9 can do about it. No typing, no chat.

| The category asks for | Where it is |
| --- | --- |
| Where abilities are used, traps first | Heatmap and spot list: Traps, Recon, Smokes, Stall, Flashes |
| Operator and Odin: who, how often, where, when | Has it, has it when they can pay, wins with and without, changes hands, usual place and "far forward" for each part of the round |
| Rosters | A team opens on its most used five agents, and the same five show in every phase. Click an enemy on the map, or use the panel, to pick any other roster they used on that map. A roster used once has too little data, so it shows what those five agents do on all the team's maps there |
| Filters | Team, map, side, player, agent, skill, weapon, time in the round, and patch or line-up |
| Density and hard numbers | Light to dark heat, red for the enemy and green for Cloud9, plus `47/69` on the map |
| Evidence | Every card shows rounds out of rounds and a Good data / Some data / Few rounds label |
| Anti-strats | "What Cloud9 can do": a pro spot that aims at the trap or Operator, opened on the tactics map, and the sites where they win fewest rounds after a plant |
| Self-scouting | Pick **Cloud9** or **Cloud9 GC** to see what others can read in us |

**Open a habit and get the next step.** The map keeps only what matters for that habit, and the card says:

- **What to say**, in one or two sentences, and **who does what**, with our players' names on the agents picked on the left.
- **Plan A** goes at the habit. **Plan B** plays away from it.
- **Watch out**: in how many rounds the habit did not happen.
- **How far to trust it.** We found each team's habits in its older matches, then looked for them in its newer ones (`src/data/proof.ts`).
  **227 of 336 (68%)** were still that player's top place. For strong habits, seen in half the rounds or more, it was **121 of 150 (81%)**.
- For an Operator, a smoke you can drag, with the share of the sniper's view it blocks. This is an estimate on a flat map.
- **Show plan**: the same answer on a full screen, to explain it to the team before the match. Each number on the map is a step of the plan.
- **Match plan**: the top three habits for each side on one page to print.

Two examples from the data:

- **Leviatán, Haven defense, most used roster:** tex places Cypher's Trapwire from C Garage in **44 of 60 rounds (73%)**.
- **G2, Lotus defense, second roster (5 maps):** JAWGEMO holds the Operator at A Main in **6 of 20 rounds (30%)** in the first 20 s,
  and in **0 of 16** at 20-40 s.

How it is counted (`scripts/build_scout.py`):

- Rounds, not casts. Two trapwires at one place in one round count once.
- A place is where the player **stood**. GRID has no landing location.
- **Where it goes** is **our estimate**, drawn as a dashed line from the agent to the skill's icon when you pick a skill (`scripts/skill_ends.py`). It uses where
  the player stood and which way they looked, and needs the same end in 3 or more rounds. Spots on the map need 3 rounds too:
  - **Omen's smokes** go to the spots where the aim lines of all pro Omens cross. A smoke that points at no spot clearly is left out.
  - **Thrown skills**, such as Snake Bite, follow one throw speed and gravity per kind. Checked against 4,566 throws that hit a player:
    half the estimates are within 5.3 m of the player who was hit, three in four within 7.9 m. That player can stand up to 4.5 m from
    the middle of the fire. Poison Cloud and other throws that do no damage use the same speeds, but could not be checked.
  - **Straight and bouncing skills**, such as Paranoia, are drawn along the way the player looked.
  - **Recon Bolt, Fault Line, Cyber Cage, drones** and others have no line, because only the direction is known. The map shows where the player stands.
  - **Skills placed on the map screen**, such as Clove's and Brimstone's smokes, show no end. The aim says nothing about them.
- Each spot of a map belongs to the place with the **shortest walk** to it, never through a wall, and the yellow plant area
  belongs to its site (`scripts/build_map_areas.py`). The faint dashed borders on the map are those same areas. The game
  gives a point for each place but no edges, so the borders are **our estimate**. **Borders** turns the lines off.
- Before the round, only the last placement counts, because traps get picked up and moved.
- The Operator and Odin are read when the barriers drop. The feed has no gun pick-ups during the round.
- "Far forward" means closer to the enemy than two in three pro holders of that gun at that time.
- A spot needs 2 or more rounds, a patch 3 or more maps, a line-up 2 or more, a team 4 or more maps on that map.
  For a line-up with 2 maps, every count of wins is left out, for maps and rounds, because it would tell how a match ended.
- VCT data ends in August 2025. Game Changers data runs into 2026. It is the hackathon's GRID data for 7 maps and 53 teams.

Each phase of the round shows where that team stands (`scripts/build_proplay.py`) and which skills it uses from where. For one
roster, each of the five agents stands at the place where it is most, and its % is how often it is there while alive. Switch
to **Cloud9 setup** to see our own. The map starts calm: it marks only the first habits in the list that have a place, counted over the whole round. **Show** opens a small panel that turns the pro spots, the places, the heatmap, the numbers, the borders and the hints
on or off. **Legend** under the map explains the marks. Hints explain every number and marker you point at. Pointing at an enemy also shows the
top 4 places where that agent is in that part of the round. The heatmap is red for the enemy and green for Cloud9. **Load pro comp**
lists what Cloud9 and other teams played on the map, by win rate, by date or by use. The drawing tools have seven
colors for every tool, `Ctrl+Z`, and enemy smoke, fire, flash, stun, slow and wall marks. Those marks are the coach's own what-if, not
match data.

---

### 3. Teams: every roster they used

Pick a team to see each five players it used: on which maps, against whom, in which leagues, and how many maps
they won. The most used roster comes first. Filter by Cloud9 or other teams, league, map and win rate. Teams with under 10 maps are hidden until you untick it.

How it is counted (`scripts/extract_rounds.py`, then `scripts/build_teams.py`):

- Real matches from the hackathon's GRID data. Maps that GRID marks as not valid are left out.
- Wins count maps, not matches. A roster is the five players on the server, so one stand-in makes a new roster.
- A team needs 4 or more maps. A roster with 1 or 2 maps lists where it played, but not its wins. They would give away how a match
  ended, which is the licensed match data. The app says so wherever it hides wins.
- League dates are the first and last match day in the data, in UTC.
- Only totals are in the app: no match list, scores or match dates.

---

### 4. Lost matches: why Cloud9 lost, and what to change

A layer in **Sandbox**, off on every visit until you turn it on. **Close** turns it off again and keeps your drawing. It lists every map Cloud9 (22) and Cloud9 GC (11) lost in the hackathon data.
Pick one to see the score, both line-ups, and three tabs: **Rounds**, **Why we lost** and **Coach**. With the AI coach on there is a fourth, **Ask AI**.

- **Rounds** shows every round: who won, spike plant (site and time left), how long it took, and the skills each team used.
  Every death is one line. Open it to see who killed them, with what, from how far, who helped, and if a teammate
  got the killer within 5 seconds. The map shows where both stood. The left and right arrow keys go through the deaths.
- A skill is named as a cause only when it did damage, or when its player got an assist without damage. Other enemy skills
  close by are marked "It may not have hit", because the data doesn't say what a flash or a scan hit.
- The data leaves out a few ultimates, such as Jett's and Reyna's, so there is no ultimate count.
- **Coach** picks what was clearly worse than usual, says what to do and where it went wrong most, and links to the rounds. It uses the reasons above plus
  7 habits, such as deaths traded, counted over 1,983 pro maps with `scripts/extract_fights.py` (local only) and
  `scripts/build_coach.py`. Pro numbers show what came together, not what caused it.
- **AI coach** is optional and off by default. It looks at the open round or at the whole match, and a switch above it shows which.
  Nothing is sent to the AI until someone presses a button. Every piece of advice has four parts: **Say this**, **Who does what** (player, agent and skill),
  **Plan B** and **Watch out**, with how often the problem did not show up in the match. That count comes from the data, not from the AI. The player names are added in the browser and never sent.
- For the **whole match**, Gemini on Google Cloud writes a plan from the same numbers (`server/coach.ts`). The browser sends only totals of the map. The server drops any step that brings
  a number or a place the facts don't have. Places come from this match (3 deaths or more) or from pro spots. To turn it on, see [`docs/deploy.md`](./docs/deploy.md#ai-coach). Everything else works without it.
- For **one round**, Gemini reads who died where, how and when, says what decided the round and what to do next time (`server/round.ts`).
  Each step shows the deaths it is about, and a click opens them on the map. It gets agents, places, weapons and times, never names of players or teams.
- **Ask AI** is a chat about the match or the open round. Explain what went wrong, or ask "What if KAY/O goes A and 4 go B?".
  Draw a tactic on the map, and the AI gets it as a list of agents, skills and arrows with the names of the places. **Sum up this chat** turns the chat into a short plan to copy.
  For each message Gemini picks what to look up, the server looks it up in `server/setups.json`, and Gemini writes the answer (`server/chat.ts`). The win rates under the answer
  come straight from the totals, not from the AI, and a sentence with a number or a place of its own is dropped. A setup needs 8 pro rounds,
  or the app says there is too little data. "Better" or "worse" needs a gap that chance alone rarely gives (2 standard errors).
  Where players stand is counted 20 seconds into the round on attack and 10 on defense, from 1,910 pro maps, with `scripts/extract_setups.py`
  (local only) and `scripts/build_setups.py`. It shows what won in the past, not a chance of winning the next match.
- **Why we lost** compares 11 things, such as rounds won after the plant, with all teams of the same league.
  The red number is the gap in rounds. A missed first kill or plant counts as part of a round, by how
  much it usually changes the result. Reasons overlap, so the numbers don't add up to the score.
- Every reason shows its count. Under 8 is marked **Low sample**, under 3 is not used as a reason.
- **How to fix it** has two general steps, plus pro spots for that side, site and part of the round.
- Deaths go to the named place whose area they are in, as drawn on the map.
- Draw on the map with the same tools as Agent tactics. Turning the layer off keeps your drawing.
- Single matches are **not in this repository**. The browser reads them from the hackathon's own
  [data repository](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter) when you open one (about
  1 MB each, `src/data/lossFeed.ts`). So this layer needs internet.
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

So TIMEOUT keeps three layers visually and conceptually separate:

| Layer | What it is |
| --- | --- |
| **Where pros used a skill, and their aim** | Real recorded data. Where they threw from, and which way they faced. |
| **Where it goes** | *Our estimate* from where they stood and looked. Always labelled so. With only the aim, a pro spot shows an example line marked **Exact spot not known**, which you can drag to your own spot. |
| **Skills you place** | *Your* own plan, put on the map by hand. Never shown as match data. |

This is enforced in code, not just documented: no `landingPosition` field exists
in our types, and `validateMatchFile` **rejects any uploaded row** carrying
`landing`, `landingPosition` or `land_position`. There is a test for it.

### 2. The LOS solver is a 2D planar approximation — and says so

*The app first had a smoke practice screen on this solver and a 60-second timeout screen, both with example data. They were taken out. The smoke on
the Next step card and Show plan are new, and use the real team data. The smoke estimate reads the walls of the map picture
(`src/engine/mapSight.ts`), not this solver. GRID has no aim for a held gun, so the first direction is our guess and you can turn it.*

VALORANT is 3D. Ascent has Heaven, Catwalk and a raised Tree platform. Our engine
is planar, so we model elevation as two discrete planes (`ground` | `elevated`)
rather than pretending to a continuous Z solve.

The rule that matters: **a ground-level smoke does not block a Heaven angle.**

- A smoke occludes a ray only when `smoke.plane === ray plane`
- A `ground` smoke reaches `elevated` only when explicitly flagged `blocksElevated`
- An `elevated` smoke never fills the ground plane beneath it
- When an elevated observer has smokes that do not reach it, the engine raises
  `elevatedAngleUnblockedWarning`

The metric is named **`planarLosBlockedPct`**. We never call it exact occlusion, anywhere.

Also: **only Smoke occludes.** Flash and Recon Dart are excluded from the raycast —
counting them would inflate the blocked share.

### 3. Sample sizes are shown, and we refuse to guess

Every percentage in the app ships with its count (`n` in the table below). The limits are in `src/types/tactics.ts`:

| Condition | Behaviour |
| --- | --- |
| always | The count is next to the number in words, such as **from 44 uses**, **from 60 rounds** or **from 7 maps** |
| `n < 8` | **Low sample** badge — shown, but visibly tagged |
| `n < 3` | **Insufficient data** — `probability` is `null` and **no bar is drawn** |

A tool that says "not enough rounds" is worth more to a coach than one that always
produces a confident-looking bar.

The occlusion adjustment (`OCCLUSION_SENSITIVITY`) is a **hand-set prior, not a
fitted model**.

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

One exception: the heatmap is red for the enemy and green for Cloud9. The two never show together, and the
key names the team in words and with an icon.

The lost match analysis in Sandbox opens, closes and changes rounds with short movements (about a quarter of a
second). They are off when the computer is set to less motion.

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
- **Team logos** are the team sprays from VALORANT, copied from the [official wiki](https://wiki.playvalorant.com/en-us/).
  They cover all 21 VCT teams and the Game Changers teams of the same organisations. They are trademarks of the teams, and
  **we have no permission from the teams**. All other teams show a badge drawn by this app: a shield with a short name and a color.
  So the logos are **off** at the start, and every team shows a drawn badge. **Real team logos** in Teams, or **Team logos** under
  **Show** on the map, turns them on. Keep them off in the hackathon video, whose rules forbid third-party trademarks without permission.
- **Scout, Agent tactics and Teams** use totals counted from the hackathon's GRID data.
  They hold no match, round, exact time or exact position.
- **Sandbox** ships only totals: league averages, and all lost maps of each Cloud9 team added up.
  Single matches are read from the hackathon's data repository while the app runs, and are not saved.
  With the AI coach on, totals of the opened map go to Google's Gemini when someone presses a button for a plan or sends a message. In a round's view, the deaths and
  skills of that round go along, without names of players or teams. The chat and the drawing go along too, and a switch leaves the drawing out.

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
  coach/       the coach's facts, shared with the server
  data/        GRID schema + validation, map geometry, sample data
  types/       strict shared domain types
  hooks/       viewport, team scout, toast
  components/  TopBar, tactics/, sandbox/, teams/, scout/, modals/, common/
  styles/      design tokens, layout, components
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
| **Junie** | Used for one change, on 29 December 2026: the first version of the calmer starting view in Agent tactics, with its tests (commit `3b553b1`). Junie stopped working for us after that, so we finished that change with Claude Code. Our JetBrains AI Ultimate licence was blocked earlier in the build, so the rest was made with WebStorm and Air, using our own AI subscription. |

`.idea/` is intentionally **tracked** in this repository as tool evidence.

---

## Intentionally cut from the MVP

Scope discipline was a deliberate strategy: a smaller product that is fully
working and fully honest beats a larger one with dead buttons. Every visible
button in TIMEOUT performs its real state change — there are no mock controls.

| Cut | Reason |
| --- | --- |
| **Molt / Delay utility** | Smoke + Flash + Recon already demonstrate utility placement. A fourth kind added content cost, not insight. |
| **Auto-Switch Plan B** | Doubles the authored callout content for a marginal gain. |

Drawing on the map and plan links were cut from the MVP too. They came back later, on
the Agent tactics screen.

What we spent that time on instead: the elevation-honesty guard, the sample-size
refusal states, the GRID schema validator, and the unit tests.
