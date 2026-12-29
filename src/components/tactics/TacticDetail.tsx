import { ArrowLeft, Clock, Crosshair, Plus, Users } from 'lucide-react'

import { GameIcon } from '../common/GameIcons.tsx'
import { ReachNote } from './ReachNote.tsx'
import { SampleCountBadge } from '../common/SampleBadges.tsx'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { Clip } from '../../data/cloud.ts'
import { StepList } from './StepList.tsx'
import type { TacticStep } from '../../data/tacticSteps.ts'
import { Clips } from './Clips.tsx'
import { ABILITY_REACH } from '../../data/abilityReach.ts'
import { sizeOnly } from '../../engine/cast.ts'
import type { MapTactics, Phase, Tactic } from '../../data/tactics.ts'
import {
  abilityName,
  agentName,
  aimText,
  baselineFor,
  mainStage,
  markerTime,
  offsetText,
  phaseHint,
  phaseLabel,
  phaseShare,
  STAGES,
  standoutMoments,
  timingText,
} from '../../data/tactics.ts'

interface TacticDetailProps {
  readonly map: MapTactics
  readonly tactic: Tactic
  readonly comboIndex: number
  /** What each player does, in order. */
  readonly steps: readonly TacticStep[]
  readonly clips: readonly Clip[]
  readonly onCombo: (index: number) => void
  readonly onBack: () => void
  /** Copies the spot into the user's own plan. */
  readonly onAdd: () => void
}

const pct = (x: number) => `${Math.round(x * 100)}%`

export function TacticDetail({ map, tactic: t, comboIndex, steps, clips, onCombo, onBack, onAdd }: TacticDetailProps) {
  const base = baselineFor(map, t)
  const stage = mainStage(t)
  const moments = standoutMoments(map, t)
  const timing = timingText(t)
  const side = t.side === 'attack' ? 'Attack' : 'Defense'
  const best: readonly Phase[] = [stage, ...moments.map((m) => m.moment)]

  return (
    <div className="tac-detail">
      <button className="tac-back" onClick={onBack}>
        <ArrowLeft size={14} /> All spots
      </button>
      <div className="tac-title">
        <AgentPortrait agent={t.agent} size={52} />
        <AbilityIcon ability={t.ability} size={40} />
        <h2>{abilityName(t.ability)} near {t.place}</h2>
      </div>
      <p className="tac-sub"><GameIcon name={t.side} size={14} /> {agentName(t.agent)} · {side} · {t.n} uses in {t.matches} matches</p>

      <button className="tac-add" onClick={onAdd}><Plus size={14} /> Add to my plan</button>

      <StepList steps={steps} time={markerTime(t, null)} />

      <section className="panel__section">
        <h3 className="panel__title"><Clock size={12} /> When</h3>
        <div className="tac-tags">
          {best.map((p) => (
            <span key={p} className="tac-tag" data-phase={p} title={phaseHint(p)}><GameIcon name={p} size={14} /> {phaseLabel(p, t.side)}</span>
          ))}
        </div>
        {timing !== null && <p className="tac-lead">{timing}</p>}
        <div className="tac-bars">
          {STAGES.map((s) => (
            <div key={s} className="tac-bar" data-phase={s} title={phaseHint(s)}>
              <span><GameIcon name={s} size={13} /> {phaseLabel(s, t.side)}</span>
              <i><b style={{ width: pct(phaseShare(t, s)) }} /></i>
              <span className="mono">{pct(phaseShare(t, s))}</span>
            </div>
          ))}
        </div>
        {moments.map((m) => (
          <p key={m.moment} className="tac-note">
            <strong>{phaseLabel(m.moment, t.side)}:</strong> used here more than usual.
          </p>
        ))}
      </section>

      <section className="panel__section">
        <h3 className="panel__title"><Crosshair size={12} /> Aim</h3>
        <p>
          {t.aim === null ? 'No set aim. Stand at the marker.' : `${aimText(t.aim)}, follow the ${steps.some((s) => s.own && s.example !== null) ? 'line' : 'arrow'}.`}
        </p>
        {steps.every((s) => !s.own || s.ends.length === 0 && s.example === null) && sizeOnly(ABILITY_REACH[t.ability]!, t.aim === null ? null : 0) && (
          <p className="tac-note">The area on the map shows its real size. The match data does not say where it lands.</p>
        )}
        <ReachNote ability={t.ability} />
      </section>

      <Clips heading="How to use it" clips={clips} />

      <section className="panel__section">
        <h3 className="panel__title"><Users size={12} /> Teammate combo</h3>
        {t.combos.length === 0 ? (
          <p>No combo here.</p>
        ) : (
          <div className="stack">
            {t.combos.map((c, i) => (
              <button
                key={`${c.agent}-${c.ability}`}
                className="tac-combo"
                aria-pressed={i === comboIndex}
                onClick={() => onCombo(i)}
              >
                <AgentPortrait agent={c.agent} size={44} />
                <strong><AbilityIcon ability={c.ability} size={20} /> {agentName(c.agent)} · {abilityName(c.ability)}</strong>
                <span>
                  {offsetText(c.offset)}
                  {c.place === null ? ', from anywhere' : `, near ${c.place}`}
                </span>
                <span className="tac-dim">{c.n} times</span>
              </button>
            ))}
          </div>
        )}
        {t.combos.length > 0 && base?.solo && base.withTeammate && (
          <p className="tac-note">
            Kill within 5 s, all spots: {base.withTeammate.killPct}% with a teammate <SampleCountBadge n={base.withTeammate.n} of="uses" />, {base.solo.killPct}% alone <SampleCountBadge n={base.solo.n} of="uses" />
          </p>
        )}
      </section>

      <section className="panel__section">
        <h3 className="panel__title">What happens next</h3>
        {t.outcome === null ? (
          <p>Not enough data.</p>
        ) : (
          <>
            <div className="tac-stats">
              <div><b className="mono">{t.outcome.killPct}%</b><span>get a kill in 5 s <SampleCountBadge n={t.outcome.n} of="uses" /></span></div>
              <div><b className="mono">{t.outcome.lossPct}%</b><span>lose a teammate in 5 s <SampleCountBadge n={t.outcome.n} of="uses" /></span></div>
            </div>
            {base?.outcome && (
              <p className="tac-dim">
                Usual for {abilityName(t.ability)}: {base.outcome.killPct}% and {base.outcome.lossPct}%. <SampleCountBadge n={base.outcome.n} of="uses" />
              </p>
            )}
          </>
        )}
      </section>
    </div>
  )
}
