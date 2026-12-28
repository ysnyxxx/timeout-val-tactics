import type { ReactNode } from 'react'
import { ArrowRight, Megaphone, ShieldAlert, Shuffle, Sparkles, Users } from 'lucide-react'

import type { CoachFact, CoachKey, CoachPlan, CoachStep, NextStep } from '../../coach/facts.ts'
import { exceptionText, factText, placeText, proText, spotText } from '../../coach/facts.ts'
import type { RoundPlan } from '../../coach/round.ts'
import type { Advice, CoachFile, Coaching } from '../../data/coach.ts'
import { askCoach, askOf, askRound } from '../../data/coach.ts'
import type { RoundStory } from '../../data/deaths.ts'
import { deathTime, playersOf } from '../../data/deaths.ts'
import type { Loss, LossesFile } from '../../data/losses.ts'
import { proHelp, reasons } from '../../data/losses.ts'
import { roundFacts } from '../../data/roundFacts.ts'
import type { MapTactics, Tactic } from '../../data/tactics.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import type { Side } from '../../types/tactics.ts'
import { AbilityIcon } from '../tactics/AbilityIcon.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { makeKept } from './kept.ts'

type Asked<Plan> = Plan | 'idle' | 'asking' | 'busy' | 'failed'
/** Going back to a match or a round asks only once. */
const matchPlans = makeKept<Asked<CoachPlan>>('idle')
const roundPlans = makeKept<Asked<RoundPlan>>('idle')

export function CoachPanel({ file, loss, map, pros, coaching, ai, onRound, onOpen }: {
  readonly file: LossesFile
  readonly loss: Loss
  readonly map: MapTactics
  readonly pros: CoachFile
  readonly coaching: Coaching
  /** The AI runs only on the live app, and only once it is turned on there. */
  readonly ai: boolean
  readonly onRound: (number: number) => void
  readonly onOpen: (tactic: Tactic, side: Side) => void
}) {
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
const proSpots = (fact: CoachFact, { who }: CoachStep) => fact.spots
  .filter((s) => who.some((task) => task.agent === s.agent && task.todo.toLowerCase().includes(s.place.toLowerCase())))
  .map((s) => spotText(s, agentName(s.agent), abilityName(s.skill)))

/** The four parts of a step. The counts under "Watch out" come from the match, not from the AI. */
function Parts({ step, loss, facts }: { readonly step: NextStep; readonly loss: Loss; readonly facts: readonly CoachFact[] }) {
  const players = playersOf(loss.rounds)
  return (
    <dl className="coach-parts">
      <dt><Megaphone size={14} aria-hidden /> Say this</dt>
      <dd className="coach-say">{step.say}</dd>
      <dt><Users size={14} aria-hidden /> Who does what</dt>
      <dd>
        <ul>
          {step.who.map(({ agent, skill, todo }) => (
            <li key={agent}>
              <AgentPortrait agent={agent} size={34} />
              <span>
                <strong>{players.has(agent) ? `${players.get(agent)} (${agentName(agent)})` : agentName(agent)}</strong>
                {skill !== null && <em><AbilityIcon ability={skill} size={18} /> {abilityName(skill)}</em>}
                <span>{todo}</span>
              </span>
            </li>
          ))}
        </ul>
      </dd>
      {step.planB !== '' && <><dt><Shuffle size={14} aria-hidden /> Plan B</dt><dd>{step.planB}</dd></>}
      {(step.watch !== '' || facts.length > 0) && (
        <>
          <dt data-risk><ShieldAlert size={14} aria-hidden /> Watch out</dt>
          <dd>{step.watch} {facts.map((f) => <span key={f.key} className="tac-dim">{exceptionText(f)} </span>)}</dd>
        </>
      )}
    </dl>
  )
}

function AiCoach({ loss, advice, ask }: { readonly loss: Loss; readonly advice: readonly Advice[]; readonly ask: () => Promise<CoachPlan> }) {
  const plan = matchPlans.use(loss.id)
  return (
    <section className="coach-ai" aria-live="polite" data-guide="ai-coach">
      <h3 className="panel__title"><Sparkles size={14} aria-hidden /> AI coach: whole match</h3>
      {typeof plan === 'string' ? (
        <Start state={plan} button="Write my plan" onGo={() => fetchPlan(matchPlans, loss.id, ask)}>
          Gemini reads this match's numbers and the pro league's, then writes a plan for the next match.
        </Start>
      ) : (
        <>
          <p className="rise">{plan.summary}</p>
          <ol className="coach-list">
            {plan.steps.map((step, i) => (
              <li key={step.title} className="coach-card">
                <h4><b>{i + 1}</b> {step.title}</h4>
                <Parts step={step} loss={loss} facts={advice.map((a) => a.fact).filter((f) => step.facts.includes(f.key))} />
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
          <p className="tac-dim">Written by AI. The numbers come from the match data. Check it with your coach.</p>
        </>
      )}
    </section>
  )
}

/** The AI coach for one round. Each step shows the deaths it is about, and a click opens them on the map. */
export function RoundCoach({ loss, coaching, round, onDeath }: {
  readonly loss: Loss
  readonly coaching: Coaching
  readonly round: RoundStory
  readonly onDeath: (id: string) => void
}) {
  const id = `${loss.id} ${round.number}`
  const plan = roundPlans.use(id)
  return (
    <section className="coach-ai" aria-live="polite" data-guide="ai-coach">
      <h3 className="panel__title"><Sparkles size={14} aria-hidden /> AI coach: round {round.number}</h3>
      {round.deaths.length === 0 ? <p>Nobody died in this round, so there is nothing to look at. Pick another one.</p> : typeof plan === 'string' ? (
        <Start state={plan} button={`Coach us on round ${round.number}`} onGo={() => fetchPlan(roundPlans, id, () => askRound({ match: askOf(loss, coaching), round: roundFacts(round) }))}>
          Gemini reads who died where, how and when in this round, then says what decided it and what to do next time.
        </Start>
      ) : (
        <>
          <p className="rise">{plan.summary}</p>
          <ol className="coach-list">
            {plan.steps.map((step, i) => (
              <li key={step.title} className="coach-card">
                <h4><b>{i + 1}</b> {step.title}</h4>
                <Parts step={step} loss={loss} facts={[...coaching.fix, ...coaching.keep].map((a) => a.fact).filter((f) => f.key === step.fact)} />
                {step.fact !== null && [...coaching.fix, ...coaching.keep].filter((a) => a.fact.key === step.fact).map(({ fact }) => <p key={fact.key} className="coach-pro">Whole match: {factText(fact)}</p>)}
                <div className="coach-moments">
                  {step.moments.map((at) => {
                    const { id: death, time, who, killer } = round.deaths[at]!
                    return (
                      <button key={death} onClick={() => onDeath(death)}>
                        <b>{deathTime(round, time)}</b>
                        {killer !== null && <><AgentPortrait agent={killer.agent} size={24} /><ArrowRight size={12} aria-label="killed" /></>}
                        <AgentPortrait agent={who.agent} size={24} />
                        <span>{who.ours ? 'Our' : 'Enemy'} {agentName(who.agent)} died{who.place !== null && ` at ${who.place}`}</span>
                      </button>
                    )
                  })}
                </div>
              </li>
            ))}
          </ol>
          <p className="tac-dim">Written by AI. The numbers and the deaths come from the match data. Click a death to see it on the map. Check the advice with your coach.</p>
        </>
      )}
    </section>
  )
}

function fetchPlan<Plan>(kept: { set: (id: string, value: Asked<Plan>) => void }, id: string, ask: () => Promise<Plan>) {
  kept.set(id, 'asking')
  ask().then((plan) => kept.set(id, plan), (error: Error) => kept.set(id, error.message === 'busy' ? 'busy' : 'failed'))
}

/** Before there is a plan. The AI is only asked with this button. */
function Start({ state, button, onGo, children }: { readonly state: 'idle' | 'asking' | 'busy' | 'failed'; readonly button: string; readonly onGo: () => void; readonly children: ReactNode }) {
  return (
    <>
      <p>{children}</p>
      <button className="coach-ask" data-busy={state === 'asking'} disabled={state === 'asking'} onClick={onGo}>
        <Sparkles size={15} aria-hidden /> {state === 'asking' ? 'Writing the plan' : state === 'idle' ? button : 'Try again'}
      </button>
      {state === 'busy' && <p className="tac-dim">The coach had too many questions. Try again in an hour.</p>}
      {state === 'failed' && <p className="tac-dim">The coach did not answer. Try again in a minute.</p>}
    </>
  )
}
