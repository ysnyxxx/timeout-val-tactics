import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'

import type { CounterPlan } from '../../data/counter.ts'
import { planCall, planText, planTitle, whoIs } from '../../data/counter.ts'
import { pctText } from '../../data/scout.ts'
import { sniperProfile } from '../../data/sniper.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { agentName } from '../../data/tactics.ts'
import { mapName, monthText } from '../../data/teams.ts'
import type { Rival } from '../tactics/useRival.ts'
import { CopyButton } from './NextStepCard.tsx'
import { PlanPicture } from './PlanPicture.tsx'
import type { NextStep } from './useNextStep.ts'

const EACH = 3

/** Everything for one map on one page, to print or save as a PDF. */
export function MatchPlan({ next, rival, map, onClose }: {
  readonly next: NextStep
  readonly rival: Rival
  readonly map: MapTactics
  readonly onClose: () => void
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  const team = rival.team!
  const attack = next.plansFor('defense', EACH)
  const defend = next.plansFor('attack', EACH)
  const sniper = next.file === null ? null : sniperProfile(next.file, 'operator', 'defense')
  const top = sniper?.players.find((p) => p.current) ?? sniper?.players[0]
  const text = [
    planTitle({ teamName: team.name, mapId: map.id }), 'WHEN WE ATTACK', ...attack.map(planText), 'WHEN WE DEFEND', ...defend.map(planText),
  ].join('\n\n')
  return createPortal(
    <div className="plan-page" role="dialog" aria-modal="true" aria-label="Match plan">
      <div className="plan-bar">
        <strong>Match plan</strong>
        <span className="tac-dim">Their clearest habits, with the answers you picked.</span>
        <span className="topbar__spacer" />
        <CopyButton text={text} label="Copy text" />
        <button className="next__go" onClick={() => window.print()}><Printer size={14} /> Print or save PDF</button>
        <button onClick={onClose}><X size={15} /> Close</button>
      </div>
      <article className="plan-paper">
        <header>
          <h1>{team.name} <span>{mapName(map.id)}</span></h1>
          <p>
            {rival.roster !== null && <><b>Their five:</b> {rival.roster.map(agentName).join(', ')}{rival.isOnce ? `, counted on all ${rival.slice!.maps} of their maps here` : `, ${rival.slice!.maps} maps`}. </>}
            Last seen {monthText(team.to)}.
          </p>
          <p><b>Our five:</b> {next.five.map((p) => (p.name === null ? agentName(p.agent) : `${whoIs(p)} (${agentName(p.agent)})`)).join(', ')}.</p>
          {sniper !== null && top !== undefined && sniper.had > 0 && (
            <p>
              <b>Sniper on defense, all maps:</b> {top.name} on {top.agents.slice(0, 3).map(agentName).join(' or ')}, {top.rounds} of {sniper.held} Operator rounds.
              {' '}They have it in {pctText(sniper.had, sniper.rounds)} of rounds and win {pctText(sniper.wonWith, sniper.had)} of those.
            </p>
          )}
        </header>
        <PlanHalf title="When we attack" plans={attack} map={map} />
        <PlanHalf title="When we defend" plans={defend} map={map} />
        <footer>Data: GRID, totals only. Skill spots come from where pros stood and aimed, so test them in a custom game. Riot Games does not endorse this app.</footer>
      </article>
    </div>,
    document.body,
  )
}

function PlanHalf({ title, plans, map }: { readonly title: string; readonly plans: readonly CounterPlan[]; readonly map: MapTactics }) {
  return (
    <section>
      <h2>{title}</h2>
      {plans.length === 0 && <p>No clear habit in our data.</p>}
      <div className="plan-cards">
        {plans.map((plan, i) => {
          const call = planCall(plan)
          return (
            <div key={plan.id} className="plan-card">
              <PlanPicture plan={plan} map={map} id={`paper-${plan.side}-${i}`} zoom={1.7} />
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
