import type { CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

import type { Death, RoundStory } from '../../data/deaths.ts'
import { deathTime, endText, nameOf } from '../../data/deaths.ts'
import { weaponName } from '../../data/weapons.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { hint } from '../common/hint.ts'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'

/** Faces closer than this, in percent of the line, are moved apart. */
const APART = 3.4

/** Positions along the line that don't cover each other, in the same order. */
function spread(at: readonly number[]): readonly number[] {
  const out: number[] = []
  for (const x of at) out.push(Math.max(x, (out.at(-1) ?? -APART) + APART))
  // Whatever was pushed past the end goes back, from the last one on.
  for (let i = out.length - 1, max = 100; i >= 0; i -= 1, max -= APART) out[i] = Math.min(out[i]!, max)
  return out
}

/** All rounds, and the picked round as a line with every death on it. */
export function RoundStrip({ rounds, round, deathId, onRound, onDeath, onClose }: {
  readonly rounds: readonly RoundStory[]
  readonly round: RoundStory
  readonly deathId: string | null
  readonly onRound: (number: number) => void
  readonly onDeath: (id: string) => void
  /** Turns lost matches off. */
  readonly onClose: () => void
}) {
  const percent = (time: number) => (100 * time) / round.length
  const row = (ours: boolean) => {
    const deaths = round.deaths.filter((d) => d.who.ours === ours)
    const at = spread(deaths.map((d) => percent(d.time)))
    return (
      <div className="round-strip__row" data-ours={ours} key={`${round.number} ${ours}`}>
        {deaths.map((d, i) => (
          <button
            key={d.id} style={{ left: `${at[i]}%`, animationDelay: `${Math.round(at[i]! * 2)}ms` }} aria-pressed={d.id === deathId} onClick={() => onDeath(d.id)}
            aria-label={`${deathTime(round, d.time)}: ${nameOf(d.who)} died`} data-hint={hintOf(round, d)}
          >
            <AgentPortrait agent={d.who.agent} size={24} />
          </button>
        ))}
      </div>
    )
  }
  const step = (by: number) => {
    const next = round.deaths[round.deaths.findIndex((d) => d.id === deathId) + by]
    if (next !== undefined) onDeath(next.id)
  }
  const index = round.deaths.findIndex((d) => d.id === deathId)
  return (
    <div className="round-strip">
      <div className="round-strip__rounds" role="group" aria-label="Rounds">
        {rounds.map((r, i) => (
          <button
            key={r.number} aria-pressed={r.number === round.number} data-won={r.won} data-half={i > 0 && rounds[i - 1]!.side !== r.side}
            aria-label={`Round ${r.number}, ${r.won ? 'won' : 'lost'}`} title={`Round ${r.number}, ${r.side}. ${endText(r)}.`} onClick={() => onRound(r.number)}
          >
            <b>{r.number}</b><span aria-hidden>{r.won ? 'W' : 'L'}</span>
          </button>
        ))}
      </div>
      <button className="round-strip__close" aria-label="Close lost match" title="Close lost match. Your drawing stays." onClick={onClose}><X size={16} aria-hidden /></button>
      <div className="round-strip__line">
        <button aria-label="Previous death" title="Previous death (left arrow key)" disabled={index <= 0} onClick={() => step(-1)}><ChevronLeft size={15} /></button>
        <div style={{ '--plant': `${round.planted === null ? 100 : percent(round.planted)}%` } as CSSProperties}>
          {row(true)}
          <div className="round-strip__time">
            {round.planted !== null && (
              <span key={round.number} style={{ left: `${percent(round.planted)}%` }} title="Bomb planted"><GameIcon name="postplant" size={13} /></span>
            )}
          </div>
          {row(false)}
        </div>
        <button aria-label="Next death" title="Next death (right arrow key)" disabled={index === round.deaths.length - 1} onClick={() => step(1)}><ChevronRight size={15} /></button>
      </div>
    </div>
  )
}

const hintOf = (round: RoundStory, d: Death) => hint(
  `${nameOf(d.who)} died`,
  `${deathTime(round, d.time)} at ${d.who.place ?? 'an unknown place'}.`,
  d.killer !== null && `Killed by ${nameOf(d.killer)}${d.with === null ? '' : ` with ${weaponName(d.with)}`}.`,
)
