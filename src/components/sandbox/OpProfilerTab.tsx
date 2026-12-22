import { MapPin } from 'lucide-react'

import type { PredictionResult, SampleTeam, SamplePlayer } from '../../types/tactics.ts'
import { REACTION_LABELS } from '../../engine/reactionModel.ts'
import { ConfidencePill, SampleCountBadge } from '../common/SampleBadges.tsx'

interface OpProfilerTabProps {
  readonly team: SampleTeam
  readonly player: SamplePlayer
  readonly predictions: readonly PredictionResult[]
  readonly onSelectPlayer: (id: string) => void
  readonly spotsShown: boolean
  readonly onToggleSpots: () => void
}

export function OpProfilerTab(props: OpProfilerTabProps) {
  const { player } = props

  return (
    <div className="panel__body stack" style={{ gap: 12 }}>
      <label className="stack" style={{ gap: 4 }}>
        <span className="panel__title" style={{ margin: 0 }}>
          Player
        </span>
        <select
          value={player.id}
          onChange={(event) => props.onSelectPlayer(event.target.value)}
          aria-label="Profiled player"
        >
          {props.team.players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.handle} — {p.role} (n={p.reactions.length})
            </option>
          ))}
        </select>
      </label>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <div className="kpi">
          <div className="kpi__label">OP Buy Rate</div>
          <div className="kpi__value">{(player.opBuyRate * 100).toFixed(0)}%</div>
          <div className="kpi__sub">n={player.opBuyRounds} rounds</div>
        </div>
        <div className="kpi">
          <div className="kpi__label">Reaction Samples</div>
          <div className="kpi__value">{player.reactions.length}</div>
          <div className="kpi__sub">matching rounds</div>
        </div>
      </div>

      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--fg-1)', lineHeight: 1.55 }}>
        <strong>{props.team.name}</strong> — {props.team.playstyle}
      </p>

      <section>
        <h3 className="panel__title">Reaction Distribution</h3>
        {props.predictions.map((result, index) => (
          <div className="reaction" key={result.reaction}>
            <div className="reaction__head">
              <span className="reaction__name">{REACTION_LABELS[result.reaction]}</span>
              <SampleCountBadge n={result.sampleCount} />
              <ConfidencePill result={result} />
              <span className="reaction__pct">
                {result.probability === null
                  ? '--'
                  : `${(result.probability * 100).toFixed(1)}%`}
              </span>
            </div>
            {result.probability === null ? (
              <p
                style={{
                  margin: '7px 0 0',
                  fontSize: 12,
                  color: 'var(--fg-1)',
                  lineHeight: 1.5,
                }}
              >
                Only {result.sampleCount} matching round(s) on record for{' '}
                {player.handle}. We will not draw a bar from that.
              </p>
            ) : (
              <div className="bar">
                <div
                  className={`bar__fill${index === 1 ? ' bar__fill--rank2' : ''}${
                    index === 2 ? ' bar__fill--rank3' : ''
                  }`}
                  style={{ width: `${result.probability * 100}%` }}
                />
              </div>
            )}
            <details className="evidence">
              <summary>Evidence</summary>
              <div className="evidence__body">{result.evidenceNote}</div>
            </details>
          </div>
        ))}
      </section>

      <button
        className="util-btn"
        onClick={props.onToggleSpots}
        aria-pressed={props.spotsShown}
        disabled={player.favoriteSpots.length === 0}
      >
        <MapPin size={15} />
        {props.spotsShown ? 'Hide Favourite Spots' : 'Highlight Favourite Spots'}
        <span className="util-btn__count">{player.favoriteSpots.length}</span>
      </button>
    </div>
  )
}
