import { FileSearch } from 'lucide-react'

import type { EvidenceRow } from '../../data/evidence.ts'
import { evidenceFor } from '../../data/evidence.ts'
import type { Insight, Slice, TeamMapScout } from '../../data/scout.ts'
import { pctText, WINDOWS } from '../../data/scout.ts'
import type { Side } from '../../types/tactics.ts'
import { Modal } from '../common/Modal.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'

/** What one habit is counted from. */
export function EvidenceModal({ data, slice, side, insight, onClose }: {
  readonly data: TeamMapScout
  readonly slice: Slice
  readonly side: Side
  readonly insight: Insight
  readonly onClose: () => void
}) {
  const spot = insight.spot!
  const report = evidenceFor(data, slice, side, spot)
  const most = Math.max(...spot.windows, 1)
  const split = (title: string, rows: readonly EvidenceRow[]) => rows.length > 0 && (
    <section>
      <h3 className="panel__title">{title}</h3>
      <ul className="proof-rows">
        {rows.map((r) => (
          <li key={r.label}>
            <span>{r.agents.length > 0 ? r.agents.map((a) => <AgentPortrait key={a} agent={a} size={24} />) : r.label} <span className="tac-dim">{r.maps} maps</span></span>
            <span className="scout-meter"><i style={{ width: r.rounds === null ? 0 : pctText(r.rounds, r.of) }} /></span>
            <span className="scout-num">{r.rounds === null ? <>under 2 of {r.of}</> : <><b>{pctText(r.rounds, r.of)}</b> {r.rounds}/{r.of}</>}</span>
          </li>
        ))}
      </ul>
    </section>
  )
  return (
    <Modal title="Where this number comes from" icon={<FileSearch size={17} />} onClose={onClose}>
      <p className="counter-habit">{insight.text}</p>
      <dl className="scout-stats">
        <div><dt>Seen</dt><dd>{spot.rounds} of {spot.of}</dd><dd className="tac-dim">rounds {data.players[spot.player]} played this agent on this side</dd></div>
        <div>
          <dt>They win</dt><dd>{pctText(report.wonWith, report.with)}</dd>
          <dd className="tac-dim">{report.wonWith} of {report.with} with it. All rounds on this side: {pctText(report.won, report.all)}</dd>
        </div>
      </dl>
      <section>
        <h3 className="panel__title">When in the round</h3>
        <ul className="proof-rows">
          {spot.windows.map((n, i) => (
            <li key={WINDOWS[i]}><span>{WINDOWS[i]}</span><span className="scout-meter"><i style={{ width: pctText(n, most) }} /></span><span className="scout-num"><b>{n}</b> rounds</span></li>
          ))}
        </ul>
      </section>
      {split('In each patch', report.patches)}
      {split('With each line-up', report.lineups)}
      <p className="tac-source">
        Patches and line-ups show when the team played 3 or more maps with them. Single rounds and matches are not shown, because the GRID data may only be published as totals.
        A skill used in two parts of one round counts in both.
      </p>
    </Modal>
  )
}
