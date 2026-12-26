import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Sparkles } from 'lucide-react'

import type { CoachFact, CoachKey, CoachPlan, CoachStep } from '../../coach/facts.ts'
import { factText, placeText, proText, spotText } from '../../coach/facts.ts'
import { loadCloud } from '../../data/cloud.ts'
import type { Advice, CoachFile } from '../../data/coach.ts'
import { askCoach, askOf, coachOf, loadCoach } from '../../data/coach.ts'
import type { Loss, LossesFile } from '../../data/losses.ts'
import { proHelp, reasons } from '../../data/losses.ts'
import type { MapTactics, Tactic } from '../../data/tactics.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import type { Side } from '../../types/tactics.ts'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'

/** AI plans are kept until the page closes, so going back to a match asks only once. */
const plans = new Map<string, CoachPlan>()

export function CoachPanel({ file, loss, map, onRound, onOpen }: {
  readonly file: LossesFile
  readonly loss: Loss
  readonly map: MapTactics
  readonly onRound: (number: number) => void
  readonly onOpen: (tactic: Tactic, side: Side) => void
}) {
  const [pros, setPros] = useState<CoachFile | null>(null)
  /** The AI runs only on the live app, and only once it is turned on there. */
  const [ai, setAi] = useState(false)
  useEffect(() => {
    let current = true
    loadCoach().then((next) => current && setPros(next), () => undefined)
    loadCloud().then((cloud) => current && setAi(cloud.coach), () => undefined)
    return () => {
      current = false
    }
  }, [])
  const coaching = useMemo(() => (pros === null ? null : coachOf(file, pros, loss, map)), [file, pros, loss, map])
  if (coaching === null || pros === null) return <p className="tac-dim">Loading the coach</p>

  const advice = [...coaching.fix, ...coaching.keep]
  const spotFor = (key: CoachKey) => {
    const reason = reasons(file, loss.league, loss.facts).find((r) => r.key === key)
    const spot = reason === undefined ? undefined : proHelp(map, loss, reason)[0]
    return spot === undefined ? null : { spot, side: reason!.side }
  }
  return (
    <>
      {ai && advice.length > 0 && <AiCoach key={loss.id} loss={loss} advice={advice} ask={() => askCoach(askOf(loss, coaching))} />}
      <section>
        <h3 className="panel__title">Work on this</h3>
        {coaching.fix.length === 0 && <p className="tac-dim">Nothing was clearly worse than usual. It was close in every part.</p>}
        <ol className="coach-list">
          {coaching.fix.map((a, i) => {
            const pro = proText(a.fact)
            const help = spotFor(a.fact.key)
            return (
              <li key={a.fact.key} className="coach-card">
                <h4><b>{i + 1}</b> {a.title}</h4>
                <p className="tac-dim">{factText(a.fact)} {placeText(a.fact)}</p>
                {pro !== null && <p className="coach-pro">{pro}</p>}
                <ul>{a.steps.map((step) => <li key={step}>{step}</li>)}</ul>
                {help !== null && (
                  <button className="coach-spot" onClick={() => onOpen(help.spot, help.side)}>
                    <AgentPortrait agent={help.spot.agent} size={26} /> Pro spot: {agentName(help.spot.agent)} {abilityName(help.spot.ability)} from {help.spot.place} <ArrowRight size={13} />
                  </button>
                )}
                {a.rounds.length > 0 && (
                  <p className="coach-rounds">See it in round {a.rounds.slice(0, 6).map((n) => <button key={n} aria-label={`Open round ${n}`} onClick={() => onRound(n)}>{n}</button>)}</p>
                )}
              </li>
            )
          })}
        </ol>
      </section>
      {coaching.killer !== null && (
        <section>
          <h3 className="panel__title">Watch this player</h3>
          <div className="coach-card coach-killer">
            <AgentPortrait agent={coaching.killer.agent} size={38} />
            <p><strong>Enemy {agentName(coaching.killer.agent)}</strong> got {coaching.killer.kills} of our {coaching.killer.of} deaths. Call where they are every round, and go at them with two players.</p>
          </div>
        </section>
      )}
      {coaching.keep.length > 0 && (
        <section>
          <h3 className="panel__title">Keep doing this</h3>
          <ul className="loss-good">
            {coaching.keep.map((a) => <li key={a.fact.key}><strong>{a.title}</strong> <span className="tac-dim">{factText(a.fact)}</span></li>)}
          </ul>
        </section>
      )}
      <p className="tac-source">
        "Usual" is what {pros[loss.league].maps.toLocaleString('en-US')} pro maps of this league show in the hackathon's GRID data. Pro numbers show what
        came together in real rounds, which is not proof that one caused the other. The steps are general advice we wrote.
      </p>
    </>
  )
}

/** The pro spots of a fact that a step makes use of. */
const proSpots = (fact: CoachFact, { todo }: CoachStep) => fact.spots
  .filter((s) => todo.toLowerCase().includes(s.place.toLowerCase()) && todo.includes(agentName(s.agent)))
  .map((s) => spotText(s, agentName(s.agent), abilityName(s.skill)))

function AiCoach({ loss, advice, ask }: { readonly loss: Loss; readonly advice: readonly Advice[]; readonly ask: () => Promise<CoachPlan> }) {
  const [plan, setPlan] = useState(plans.get(loss.id) ?? null)
  const [state, setState] = useState<'idle' | 'asking' | 'busy' | 'failed'>('idle')
  const go = () => {
    setState('asking')
    ask().then((next) => {
      plans.set(loss.id, next)
      setPlan(next)
      setState('idle')
    }, (error: Error) => setState(error.message === 'busy' ? 'busy' : 'failed'))
  }
  return (
    <section className="coach-ai" aria-live="polite">
      <h3 className="panel__title"><Sparkles size={14} aria-hidden /> AI coach</h3>
      {plan === null ? (
        <>
          <p>Gemini reads this match's numbers and the pro league's, then writes a plan for the next match.</p>
          <button className="coach-ask" data-busy={state === 'asking'} disabled={state === 'asking'} onClick={go}>
            <Sparkles size={15} aria-hidden /> {state === 'asking' ? 'Writing the plan' : state === 'idle' ? 'Write my plan' : 'Try again'}
          </button>
          {state === 'busy' && <p className="tac-dim">The coach had too many questions. Try again in an hour.</p>}
          {state === 'failed' && <p className="tac-dim">The coach did not answer. The notes below still work.</p>}
        </>
      ) : (
        <>
          <p className="rise">{plan.summary}</p>
          <ol className="coach-list">
            {plan.steps.map((step, i) => (
              <li key={step.title} className="coach-card">
                <h4><b>{i + 1}</b> {step.title}</h4>
                <p>{step.todo}</p>
                {step.facts.map((key) => {
                  const fact = advice.find((a) => a.fact.key === key)?.fact
                  return fact !== undefined && <p key={key} className="coach-pro">{[factText(fact), placeText(fact), ...proSpots(fact, step)].filter(Boolean).join(' ')}</p>
                })}
              </li>
            ))}
          </ol>
          {plan.practice.length > 0 && (
            <>
              <h4 className="panel__title">Practice before the next match</h4>
              <ul className="coach-practice">{plan.practice.map((p) => <li key={p}>{p}</li>)}</ul>
            </>
          )}
          <p className="tac-dim">Written by AI from the numbers shown under each step. Check it with your coach.</p>
        </>
      )}
    </section>
  )
}
