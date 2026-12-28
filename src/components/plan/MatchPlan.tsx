import { useMemo } from 'react'
import { Copy, Printer, X } from 'lucide-react'

import type { CounterPlan, OurPlayer } from '../../data/counter.ts'
import { planCall, plansFor, planText } from '../../data/counter.ts'
import { pctText } from '../../data/scout.ts'
import { sniperProfile } from '../../data/sniper.ts'
import { agentName } from '../../data/tactics.ts'
import { mapName, monthText } from '../../data/teams.ts'
import type { Match } from '../../hooks/useMatch.ts'
import { planBox } from '../counter/planBox.ts'
import { PlanMarks } from '../counter/PlanMarks.tsx'
import { BlueprintWalls } from '../map/BlueprintLayers.tsx'
import { MapBase } from '../map/MapBase.tsx'

interface MatchPlanProps {
  readonly match: Match
  readonly five: readonly OurPlayer[]
  readonly saved: readonly CounterPlan[]
  readonly onCopy: (text: string) => void
  readonly onClose: () => void
}

const EACH = 3

/** Everything for one map on one page, to print or save as a PDF. */
export function MatchPlan({ match, five, saved, onCopy, onClose }: MatchPlanProps) {
  const { team, mapId, data, scout } = match
  const attack = useMemo(() => plansFor(match, five, saved, 'defense', EACH).slice(0, EACH), [match, five, saved])
  const defend = useMemo(() => plansFor(match, five, saved, 'attack', EACH).slice(0, EACH), [match, five, saved])
  const sniper = sniperProfile(scout, 'operator', 'defense')
  const top = sniper.players.find((p) => p.current) ?? sniper.players[0]
  const lines = [
    `${team.name}, ${mapName(mapId)}`,
    'WHEN WE ATTACK', ...attack.map(planText), 'WHEN WE DEFEND', ...defend.map(planText),
  ]
  return (
    <div className="plan-page" role="dialog" aria-modal="true" aria-label="Match plan">
      <div className="plan-bar">
        <strong>Match plan</strong>
        <span className="tac-dim">Saved plans come first. The rest are their clearest habits.</span>
        <span style={{ flex: 1 }} />
        <button onClick={() => onCopy(lines.join('\n\n'))}><Copy size={14} /> Copy text</button>
        <button className="cta-auto" onClick={() => window.print()}><Printer size={14} /> Print or save PDF</button>
        <button onClick={onClose} aria-label="Close"><X size={16} /></button>
      </div>
      <article className="plan-paper">
        <header>
          <h1>{team.name} <span>{mapName(mapId)}</span></h1>
          <p>
            {data.all.maps} maps, won {data.all.won}. Last seen {monthText(team.to)}.
            {' '}<b>Our five:</b> {five.map((p) => `${p.name} (${agentName(p.agent)})`).join(', ')}
          </p>
          {top !== undefined && sniper.had > 0 && (
            <p>
              <b>Sniper:</b> {top.name} on {top.agents.map(agentName).join(' or ')}, {top.rounds} of {sniper.held} Operator rounds on defense, all maps.
              {' '}The team has it in {pctText(sniper.had, sniper.rounds)} of defense rounds and wins {pctText(sniper.wonWith, sniper.had)} of those.
            </p>
          )}
        </header>
        <PlanHalf title="When we attack" plans={attack} match={match} />
        <PlanHalf title="When we defend" plans={defend} match={match} />
        <footer>Data: GRID, totals only. Skill spots come from where pros stood and aimed: test them in a custom game. TIMEOUT isn&apos;t endorsed by Riot Games.</footer>
      </article>
    </div>
  )
}

function PlanHalf({ title, plans, match: { map } }: { readonly title: string; readonly plans: readonly CounterPlan[]; readonly match: Match }) {
  return (
    <section>
      <h2>{title}</h2>
      {plans.length === 0 && <p>No clear habit in our data.</p>}
      <div className="plan-cards">
        {plans.map((plan) => {
          const call = planCall(plan)
          const box = planBox(plan, map)
          const id = `paper-${plan.id.replace(/\W/g, '')}`
          return (
            <div key={plan.id} className="plan-card">
              <svg viewBox={`${box.x} ${box.y} ${box.size} ${box.size}`} role="img" aria-label={plan.habit}>
                <defs>
                  <clipPath id="tac-disc" clipPathUnits="objectBoundingBox"><circle cx="0.5" cy="0.5" r="0.5" /></clipPath>
                </defs>
                <MapBase idPrefix={id} geometry={map.geometry} />
                <BlueprintWalls geometry={map.geometry} />
                <PlanMarks plan={plan} map={map} k={(1.7 * box.size) / 1000} />
              </svg>
              <p className="plan-say">{call.say}</p>
              <ol>{call.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              <p className="plan-small">{call.danger}. Seen {plan.rounds} of {plan.of}.</p>
            </div>
          )
        })}
      </div>
    </section>
  )
}
