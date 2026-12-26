import type { TacticStep } from '../../data/tacticSteps.ts'
import { afterText, noEndText } from '../../data/tacticSteps.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'

/** What each player does, in order. The numbers are the ones on the map. */
export function StepList({ steps, time }: {
  readonly steps: readonly TacticStep[]
  /** The usual time of the spot, as on its marker. */
  readonly time: string | null
}) {
  const ends = steps.some((s) => s.ends.length > 0 || s.pathEnd !== null)
  return (
    <section className="panel__section tac-steps">
      <h3 className="panel__title">{steps.length > 1 ? 'What each player does' : 'What to do'}</h3>
      <ol>
        {steps.map((s, i) => {
          const none = noEndText(s)
          return (
            <li key={s.own ? 'own' : 'mate'}>
              {steps.length > 1 && <b className="tac-steps__n">{i + 1}</b>}
              <AgentPortrait agent={s.agent} size={36} />
              <span>
                <strong><AbilityIcon ability={s.ability} size={18} /> {agentName(s.agent)}: {abilityName(s.ability)}</strong>
                <span>{s.text}</span>
                {none !== null && <span className="tac-dim">{none}</span>}
                {s.place === null && <span className="tac-dim">There is no usual place to stand.</span>}
                {s.stands !== null && <span className="tac-dim">Stands at {s.place}: {s.stands} of {s.of} times</span>}
                {s.ends.map((e, k) => <span key={e.at.x + e.at.y} className="tac-dim">{k > 0 && e.place === s.ends[0]!.place ? 'The other spot' : e.place}: {e.n} of {s.of} times</span>)}
                <em>{i === 0 ? (time === null || !s.own ? 'First' : time === 'Pre' ? 'Before the round' : `Usually at ${time}`) : afterText(s.after)}</em>
              </span>
            </li>
          )
        })}
      </ol>
      {ends && <p className="tac-dim">Where a skill goes is our estimate from where they stood and which way they looked.</p>}
    </section>
  )
}

/** The same steps under the map. */
export function StepCaption({ steps }: { readonly steps: readonly TacticStep[] }) {
  return (
    <ol className="tac-says">
      {steps.map((s, i) => (
        <li key={s.own ? 'own' : 'mate'}>
          <b className="tac-steps__n">{i + 1}</b> <span>{i > 0 && <>{afterText(s.after)}: </>}{s.text}</span>
        </li>
      ))}
    </ol>
  )
}
