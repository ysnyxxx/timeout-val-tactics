# AI_SHOWCASE — How TIMEOUT Was Actually Built

**Submitted for the Best AI-Powered Workflow Story bonus award.**

> **Draft status.** The workflow below is a factual account of how this repo was
> built. Four screenshot slots are marked `[INSERT SCREENSHOT: ...]` below, ranked
> by priority. **Slots 1 and 2 are the ones that matter** — they are the direct
> evidence of JetBrains tool usage and of the payoff. Slot 3 is the best story
> beat if there is time; slot 4 is optional.

**Tooling:** WebStorm (primary IDE) + JetBrains Air (AI surface, connected to our
own Claude Code subscription). Junie wrote the first version of one change, the calmer
starting view in Agent tactics, and we finished it with Claude Code. Our AI Ultimate
licence was blocked earlier in the build, so the rest was made without Junie. We report what we actually did.

---

## The one-sentence story

We did not ask an AI to "build a VALORANT app." We used AI as a **contract-first
engineering partner**: types and failing tests before implementation, an explicit
mandate to push back when the data could not support a feature, and a human
decision at every scope cut.

The measurable result: **66 unit tests, zero ESLint errors, zero dead buttons** —
and, the part we care about most, **three features we deliberately did not ship
because the data did not justify them.**

---

## 1. Contract first: types and failing tests before any implementation

Sprint 1 produced no UI at all. On purpose.

The first artifacts were `src/types/tactics.ts` (strict domain types) and
`src/engine/__tests__/raycast.test.ts` — the geometry edge cases written *before*
the geometry:

- a ray exactly parallel to a wall segment (must return `null`, never `NaN`)
- a ray striking a segment's exact endpoint (must hit at both `u=0` and `u=1`)
- a ray originating *inside* a smoke circle (must clip at `0`, never negative)
- a ground smoke under an elevated observer (must **not** block)

Writing the adversarial cases first changed the implementation. The parallel-ray
case forced an epsilon guard *before* the division rather than a `NaN` check
after it. The endpoint case forced an epsilon-widened `u` range. Both are the
kind of bug that surfaces as a visual glitch three days later, during a demo
recording, with no time left to fix it.

`src/engine/` still has **zero React imports**. The maths is testable in isolation
and could move to a worker unchanged.

[INSERT SCREENSHOT — PRIORITY 4 (optional): WebStorm split view — `src/types/tactics.ts` on the left, the
failing red `raycast.test.ts` run on the right, before any engine code existed.]

---

## 2. The AI caught a submission-blocking `.gitignore` bug in the first 10 minutes

The hackathon requires committing `.idea/` as JetBrains tool evidence. Our action
plan listed that step as **Done**.

The first thing the agent did in Sprint 1 was not write code. It ran
`git check-ignore -v .idea` and got:

```
.gitignore:18:.idea     .idea
```

The stock Vite template ships `.idea` inside `.gitignore`. Our "Done" checkbox was
wrong, and `git ls-files .idea` returned **zero files**. We would have submitted
with no tool evidence at all.

The fix replaced that ignore line with an explicit comment block, and we now run
it as a gate every sprint:

```sh
git check-ignore .idea   # must exit 1
git check-ignore .air    # must exit 1
```

**Lesson:** the useful AI behaviour here was not code generation. It was
*verifying a claim we had already marked complete*.

[INSERT SCREENSHOT — PRIORITY 3: WebStorm terminal showing `git check-ignore -v .idea` hitting
`.gitignore:18`, and the later run exiting 1 after the fix.]

---

## 3. The data constraint that reshaped the product

During planning, a Cloud9 engineer clarified that GRID and Riot data expose a
player's **cast position, view direction and movement** — but **not** where an
ability actually landed.

Most submissions will quietly interpolate a landing point and draw it. We did the
opposite and made the limitation a feature:

| Layer | Status |
| --- | --- |
| Historical Cast Origin + Aim Cone | Real recorded data |
| Simulated Landing Zone | The coach's own what-if, labelled as a simulation |

Then we made it **impossible to violate by accident**. `validateMatchFile` rejects
any uploaded row carrying `landing`, `landingPosition` or `land_position`:

```
Landing positions are not part of the GRID schema.
Refusing to import fabricated landing data.
```

A test asserts that rejection. The honesty is enforced by the build, not by
anyone remembering.

---

## 4. Where the AI pushed back on us — three times

We explicitly instructed the agent to flag when a request would produce a
dishonest or unsupportable result. It did, three times, and each one changed the
product.

### a. "Exact sightline blocked %"

Our own action plan's acceptance criterion read *"returning exact Sightline
Blocked %"*. The agent flagged the word **exact**: the number is exact for the 2D
model, not for a 3D game with elevation, crouch and head-glitch angles.

Renamed throughout to **`planarLosBlockedPct`**, surfaced as
**"LOS Blocked · 2D approx."** A C9 coach reading "exact" and then spotting a
Heaven angle would have cost us our credibility in five seconds.

### b. Reaction probabilities computed from n = 2

Our spec called for "ranked reaction probability bars." The agent pointed out that
with roughly 15 games of sample data, per-player-per-situation cells land in
single digits — and a bar drawn from `n = 2` is theatre.

That produced the honesty contract now enforced in `reactionModel.ts`: `n` always
shown · `n < 8` tagged **Low sample** · `n < 3` renders **Insufficient data** with
**no bar at all**.

We then went further and shipped a sample player (`SMPL-B3`) with **n = 2 on
purpose**, so judges can *watch the tool refuse to answer*.

### c. A ground smoke "blocking" Heaven

Our callout list included Heaven. Our solver was planar. The agent flagged that a
VALORANT-literate judge would spot a ground smoke appearing to block a Heaven
angle instantly.

That became the `ElevationPlane` model, the `elevatedAngleUnblockedWarning` flag,
and the **ANGLE OPEN** marker on the map. It is now the single most-tested
behaviour in the codebase — and the strongest beat in our demo video.

[INSERT SCREENSHOT — PRIORITY 2: the running app with the `A Execute vs OP` preset loaded —
**ANGLE OPEN** over the Heaven Operator, `0.0%` LOS Blocked, and the written
"Angle still open" warning in the Live Sim panel.]

---

## 5. Live smoke tests through Air's IDE Browser, not just green checkmarks

A passing test suite does not prove an app runs. After each sprint the agent drove
the real app through Air's IDE Browser against the dev server and read the actual
DOM rather than trusting the build:

- `A Execute vs OP` preset → utility budgets decremented to "Smoke 2 left"
- Heaven Operator → **ANGLE OPEN** rendered, `0.0%` blocked
- OP Profiler → `SMPL-B3` → three × **INSUFFICIENT DATA**, values `--`, **no bars**
- Timeout HUD → clock counted 60 → 43s, triggers responded, and an unauthored
  combination degraded honestly to **CLOSEST MATCH**
- Console: **zero errors, zero warnings**

In Sprint 3 the same loop measured the DOM to confirm a layout fix rather than
eyeballing it: KPI labels went from four wrapped lines to exactly one (12px
against an 11.875px line-height), and the Timeout map's `viewBox` was confirmed
cropped from `0 0 1000 1000` to `447 79 528 528`.

[INSERT SCREENSHOT — PRIORITY 1: JetBrains Air IDE Browser beside the editor, showing the
Timeout HUD running with the live countdown.]

---

## 6. What we chose not to build

Seven features were cut (listed in the
[README](./README.md#intentionally-cut-from-the-mvp)): Molt/Delay, freehand
drawing, Match Insights, sound toggle, Auto-Switch Plan B, share links,
multi-map.

After the MVP, the team brought three of these back on the Agent tactics screen:
drawing on the map, plan links and more maps.

The AI's role was to make each cut *cheap to reason about* — surfacing what each
would cost against a 21-day calendar spanning Christmas and New Year, with one
engineer. **Every cut decision was made by a human.** The agent's standing
instruction was to finish the agreed scope completely rather than silently
widening it, and to say plainly when something fell outside it.

The time that bought us: the elevation guard, the refusal states, the schema
validator, and 66 tests.

---

## The honest summary

AI wrote a large share of the TypeScript in this repository. It did not decide
what TIMEOUT should be, which features to cut, or which compromises were
acceptable. Those were ours.

Its highest-value contributions were not lines of code. They were:

1. checking a claim we had already marked done (`.idea`),
2. refusing to print a number that `n = 2` could not support,
3. and insisting the word **"exact"** come out of a metric that was never exact.

That is the workflow we would defend in front of a coach.
