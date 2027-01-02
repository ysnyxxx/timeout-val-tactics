import type { ReactNode } from 'react'
import { AlertTriangle, ArrowRight, Info } from 'lucide-react'

import type { GunReport, Idea, Insight, ScoutFilter, SpotCount, TeamMapScout } from '../../data/scout.ts'
import { evidence, EVIDENCE_TEXT, gunName, GUNS, pctText, WINDOW_SHORT, WINDOWS } from '../../data/scout.ts'
import type { Tactic } from '../../data/tactics.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AbilityIcon } from '../tactics/AbilityIcon.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'

/** How much data is behind a number, in words and in an icon. */
export function EvidencePill({ rounds }: { readonly rounds: number }) {
  const level = evidence(rounds)
  const weak = level !== 'good' && level !== 'ok'
  return (
    <span className={`pill pill--${weak ? 'low' : level === 'ok' ? 'none' : 'ok'}`}>
      {weak ? <AlertTriangle size={11} aria-hidden /> : <Info size={11} aria-hidden />} {EVIDENCE_TEXT[level]}
    </span>
  )
}

/** A warning beside a number that is counted from too few rounds to trust. */
export function FewRounds({ rounds }: { readonly rounds: number }) {
  return ['few', 'low', 'none'].includes(evidence(rounds)) ? <EvidencePill rounds={rounds} /> : null
}

/** Each habit in a few words. The picked one also gives the numbers left out, and opens to show what to do about it. */
export function InsightList({ insights, picked, onPick, children }: {
  readonly insights: readonly Insight[]
  readonly picked: Insight | null
  readonly onPick: (insight: Insight) => void
  readonly children: ReactNode
}) {
  return (
    <ol className="scout-insights">
      {insights.map((insight) => (
        <li key={insight.id}>
          <button aria-pressed={insight === picked} onClick={() => onPick(insight)}>
            {insight.spot !== null
              ? <AbilityIcon ability={insight.spot.ability!} size={30} />
              : <GameIcon name={insight.kind === 'gun' ? 'operator' : 'postplant'} size={24} />}
            <span>
              <strong>{insight.short}</strong>
              <span className="scout-insights__count"><span className="tac-dim">{insight.count}</span> <EvidencePill rounds={insight.basis} /></span>
              {insight === picked && insight.proof !== insight.count && <span className="tac-dim">{insight.kind === 'skill' ? '' : `${insight.text}. `}{insight.proof}.</span>}
            </span>
          </button>
          {insight === picked && children}
        </li>
      ))}
    </ol>
  )
}

export function IdeaList({ ideas, onOpen }: { readonly ideas: readonly Idea[]; readonly onOpen: (tactic: Tactic) => void }) {
  return (
    <ul className="scout-ideas">
      {ideas.map((idea) => (
        <li key={idea.id}>
          {idea.tactic !== null && <AgentPortrait agent={idea.tactic.agent} size={34} />}
          <span>
            <strong>{idea.text}</strong>
            <span className="tac-dim">{idea.proof}</span>
            {idea.tactic !== null && (
              <button className="tac-back" onClick={() => onOpen(idea.tactic!)}>See it on the map <ArrowRight size={12} /></button>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Holders with fewer rounds than this are only counted. */
const MIN_HOLDER = 5

/** Who has the gun, when they get it and where they stand as the round goes on. */
export function GunPanel({ report, data, allRosters }: {
  readonly report: GunReport
  readonly data: TeamMapScout
  /** The team's numbers are from every roster, not only the one picked. */
  readonly allRosters: boolean
}) {
  const name = gunName(report.gun)
  const price = GUNS.find((g) => g.id === report.gun)!.price
  const without = report.rounds - report.had
  const shown = report.holders.filter((h, i) => i === 0 || h.rounds >= MIN_HOLDER)
  const stats: readonly (readonly [string, string, string])[] = [
    [`Has the ${name}`, pctText(report.had, report.rounds), `${report.had} of ${report.rounds} rounds`],
    ['Has it when they can pay', pctText(report.hadWhenPaying, report.couldPay), `${report.hadWhenPaying} of ${report.couldPay} rounds with ${price} credits or the gun`],
    ['Wins with it', ...(report.wins === null
      ? ['-', 'Hidden because of the match data license'] as const
      : [pctText(report.wins.withGun, report.had), `${report.wins.withGun} of ${report.had} rounds. Without: ${pctText(report.wins.all - report.wins.withGun, without)}`] as const)],
    ['Changes hands', report.carried === 0 ? '-' : pctText(report.newHolder, report.carried), report.carried === 0 ? 'Not enough rounds' : `New holder ${report.newHolder} of ${report.carried} times`],
  ]
  return (
    <section>
      <h3 className="panel__title">{name} in numbers{allRosters && ', from every roster'}</h3>
      <dl className="scout-stats">
        {stats.map(([label, value, note]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd><dd className="tac-dim">{note}</dd></div>
        ))}
      </dl>
      <h3 className="panel__title">Who holds it, and where</h3>
      {shown.map((h) => (
        <div className="scout-holder" key={`${h.player}-${h.agent}`}>
          <p>
            <AgentPortrait agent={h.agent} size={30} />
            <span>
              <strong>{data.players[h.player]}</strong> on {agentName(h.agent)}
              <span className="tac-dim">{h.rounds} of {report.held} {name} rounds. Bought {h.bought}, kept {h.kept}{h.won !== null && `. Won ${h.won}`}</span>
            </span>
            <EvidencePill rounds={h.rounds} />
          </p>
          <table>
            <thead><tr><th>Time</th><th>Most at</th><th>Rounds</th><th title="Closer to the enemy than two in three pro holders at that time">Far forward</th></tr></thead>
            <tbody>
              {h.windows.filter((w) => w.of > 0).map((w) => (
                <tr key={w.window}>
                  <td>{WINDOWS[w.window]}</td>
                  <td>{w.place ?? 'Moves around'}</td>
                  <td>{w.place === null ? `${w.of} alive` : <><b>{pctText(w.rounds, w.of)}</b> {w.rounds}/{w.of}</>}</td>
                  <td><b>{pctText(w.forward, w.of)}</b> {w.forward}/{w.of}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {shown.length < report.holders.length && (
        <p className="tac-dim">{report.holders.length - shown.length} more held it in under {MIN_HOLDER} rounds each.</p>
      )}
      <p className="tac-source">Far forward = closer to the enemy than two in three pro {name} holders at that time.</p>
    </section>
  )
}

export function SpotTable({ spots, data, filter, hovered, onHover }: {
  readonly spots: readonly SpotCount[]
  readonly data: TeamMapScout
  readonly filter: ScoutFilter
  readonly hovered: string | null
  readonly onHover: (key: string | null) => void
}) {
  return (
    <ol className="scout-spots">
      {spots.map((s) => {
        const most = Math.max(...s.windows, 1)
        return (
          <li key={s.key} data-on={s.key === hovered} onPointerEnter={() => onHover(s.key)} onPointerLeave={() => onHover(null)}>
            {s.ability === null ? <AgentPortrait agent={s.agent} size={28} /> : <AbilityIcon ability={s.ability} size={28} />}
            <span>
              <strong>{s.place}</strong>
              <span className="tac-dim">
                {data.players[s.player]}{!data.current.includes(s.player) && ' (earlier player)'}, {s.ability === null ? agentName(s.agent) : `${agentName(s.agent)} ${abilityName(s.ability)}`}
              </span>
            </span>
            <span className="scout-num"><b>{pctText(s.rounds, s.of)}</b> {s.rounds}/{s.of}</span>
            <span className="scout-meter"><i style={{ width: pctText(s.rounds, s.of) }} /></span>
            <span className="scout-times" role="img" aria-label={s.windows.map((n, i) => `${WINDOWS[i]}: ${n}`).join(', ')}>
              {s.windows.map((n, i) => (
                <span key={WINDOW_SHORT[i]} data-on={filter.window === i} title={`${WINDOWS[i]}: ${n} rounds`}>
                  <i style={{ height: `${(100 * n) / most}%` }} />
                  <em>{WINDOW_SHORT[i]}</em>
                </span>
              ))}
            </span>
            {s.won !== null && <span className="tac-dim scout-won">Won {s.won} of {s.wonOf} rounds from here</span>}
          </li>
        )
      })}
    </ol>
  )
}
