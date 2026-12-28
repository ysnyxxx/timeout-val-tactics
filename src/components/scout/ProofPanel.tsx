import { useMemo } from 'react'
import { Check, X } from 'lucide-react'

import totals from '../../data/proof.json'
import { checkHabits, MIN_NEWER } from '../../data/proof.ts'
import type { TeamScout } from '../../data/scout.ts'
import { pctText } from '../../data/scout.ts'
import { abilityName } from '../../data/tactics.ts'
import { mapName } from '../../data/teams.ts'

/** Can a coach trust a habit from old matches? Counted, not claimed. */
export function ProofPanel({ scout }: { readonly scout: TeamScout }) {
  const checks = useMemo(() => checkHabits(scout), [scout])
  const held = checks.filter((c) => c.repeated).length
  return (
    <section className="proof">
      <h3 className="panel__title">Do habits last?</h3>
      <p className="proof__big"><b>{totals.repeated} of {totals.checked}</b> habits were still there in later matches ({pctText(totals.repeated, totals.checked)})</p>
      <p className="tac-dim">
        We looked for habits in older patches only, then checked newer ones, for {totals.teams} teams. For comparison, players on other teams like the same spot best {totals.othersPct}% of the time.
      </p>
      {checks.length === 0
        ? <p className="tac-dim">This team has too few maps in two patches to check on its own.</p>
        : (
          <details className="evidence">
            <summary>This team: {held} of {checks.length}</summary>
            <ul>
              {checks.map((c) => (
                <li key={[c.mapId, c.side, c.player, c.agent, c.ability, c.older.from].join()}>
                  {c.repeated ? <Check size={14} aria-label="Still there" /> : <X size={14} aria-label="Changed" />}
                  <span>
                    {c.player}, {abilityName(c.ability)}, {c.place}
                    <span className="tac-dim">
                      {mapName(c.mapId)} {c.side}: {pctText(c.older.rounds, c.older.of)} before, {pctText(c.newer.rounds, c.newer.of)} after
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      <p className="tac-source">Still there = it is still the player&apos;s favourite place for that skill, over {MIN_NEWER} or more newer rounds.</p>
    </section>
  )
}
