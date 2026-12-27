import type { ReactNode } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, Sparkles } from 'lucide-react'

import type { CoachFile } from '../../data/coach.ts'
import { askOf, coachOf, loadCoach } from '../../data/coach.ts'
import type { RoundStory } from '../../data/deaths.ts'
import type { Loss, LossesFile, LostAt, MapResult, Reason } from '../../data/losses.ts'
import { costly, dayText, detail, helpful, isLowSample, OWN_TEAMS, proHelp, REASONS, reasons, total } from '../../data/losses.ts'
import type { Drawing } from '../../coach/drawing.ts'
import { COUNTS } from '../../coach/facts.ts'
import type { MapTactics, Tactic } from '../../data/tactics.ts'
import { abilityName, agentName, phaseLabel } from '../../data/tactics.ts'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { mapName } from '../../data/teams.ts'
import type { Side } from '../../types/tactics.ts'
import { SampleCountBadge } from '../common/SampleBadges.tsx'
import { GameIcon } from '../common/GameIcons.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { AiScope } from './AiScope.tsx'
import { ChatPanel } from './ChatPanel.tsx'
import { CoachPanel, RoundCoach } from './CoachPanel.tsx'
import { RoundTimeline } from './RoundTimeline.tsx'

interface LossReportProps {
  readonly file: LossesFile
  readonly loss: Loss
  readonly map: MapTactics
  readonly picked: Reason | null
  readonly tab: LossTab
  /** The AI runs only on the live app, and only once it is turned on there. */
  readonly ai: boolean
  readonly onTab: (tab: LossTab) => void
  /** The AI looks at the whole match, not only at the open round. */
  readonly whole: boolean
  readonly onWhole: (whole: boolean) => void
  /** What is on the map, for the AI. */
  readonly drawing: Drawing | null
  /** The round and the death that are open. */
  readonly round: RoundStory | null
  readonly deathId: string | null
  readonly follow: boolean
  readonly onRound: (number: number) => void
  readonly onClose: () => void
  readonly onDeath: (id: string) => void
  readonly onPick: (reason: Reason) => void
  /** Puts an agent on the map with the next click. */
  readonly onAgent: (agent: string, enemy: boolean) => void
  readonly onOpen: (tactic: Tactic | null, side: Side) => void
}

const TABS = [['rounds', 'Rounds', 'late'], ['why', 'Why we lost', 'kill'], ['coach', 'Coach', 'combo'], ['chat', 'Ask AI', 'ai']] as const
export type LossTab = (typeof TABS)[number][0]

const STAGES: readonly LostAt[] = ['start', 'mid', 'late', 'postplant']

const rounds = (n: number) => `${n} ${n === 1 ? 'round' : 'rounds'}`
/** Whole rounds are easier to compare with a count than 2.7. */
const usually = (reason: Reason) => `Usual: ${Math.round(reason.usual)}`

export function LossReport({ file, loss, map, picked, tab, ai, onTab, whole, onWhole, drawing, round, deathId, follow, onRound, onClose, onDeath, onPick, onAgent, onOpen }: LossReportProps) {
  const [pros, setPros] = useState<CoachFile | null>(null)
  useEffect(() => {
    let current = true
    loadCoach().then((next) => current && setPros(next), () => undefined)
    return () => {
      current = false
    }
  }, [])
  const coaching = useMemo(() => (pros === null ? null : coachOf(file, pros, loss, map)), [file, pros, loss, map])
  const aiRound = ai && !whole ? round : null
  const all = reasons(file, loss.league, loss.facts)
  const bad = costly(all)
  const good = helpful(all)
  const own = OWN_TEAMS.find((t) => t.id === loss.team)!.name
  const lost = file.teams[loss.team]!
  const always = costly(reasons(file, loss.league, lost.facts)).slice(0, 3)
  return (
    <div className="scout-report">
      <header>
        <h2><TeamBadge name={loss.against.name} size={26} /> Lost to {loss.against.name} <span>{mapName(loss.map)} {loss.score[0]}-{loss.score[1]}</span></h2>
        <p className="tac-dim">
          {loss.event}, {loss.stage}. {dayText(loss.date)}. Match: {loss.series[0]}-{loss.series[1]} in maps.
        </p>
      </header>

      <section>
        <h3 className="panel__title">Agents</h3>
        <LineupRow name={own} agents={loss.agents} onAgent={(id) => onAgent(id, false)} />
        <LineupRow name={loss.against.name} agents={loss.enemies} onAgent={(id) => onAgent(id, true)} enemy />
        <p className="tac-dim">Click one, then the map, to put it in your drawing.</p>
      </section>

      <div className="segmented loss-tabs" role="group" aria-label="Report">
        {TABS.filter(([id]) => id !== 'chat' || ai).map(([id, name, icon]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => onTab(id)}>{icon === 'ai' ? <Sparkles size={14} aria-hidden /> : <GameIcon name={icon} size={14} />} {name}</button>
        ))}
      </div>

      <div key={tab} className="rise loss-tab">
      {tab === 'rounds' && (
        <RoundTimeline rounds={loss.rounds} round={round} deathId={deathId} follow={follow} own={own} enemy={loss.against.name} onRound={(n) => (n === round?.number ? onClose() : onRound(n))} onDeath={onDeath} />
      )}
      {(tab === 'coach' || tab === 'chat') && coaching === null && <p className="tac-dim">Loading the coach</p>}
      {ai && (tab === 'coach' || tab === 'chat') && coaching !== null && <AiScope loss={loss} round={round} whole={whole} onWhole={onWhole} onPickRound={() => onTab('rounds')} />}
      {tab === 'chat' && coaching !== null && <ChatPanel key={loss.id} loss={loss} coaching={coaching} match={askOf(loss, coaching)} round={aiRound} drawing={drawing} />}
      {tab === 'coach' && coaching !== null && aiRound !== null && <RoundCoach loss={loss} coaching={coaching} round={aiRound} onDeath={onDeath} />}
      {tab === 'coach' && coaching !== null && pros !== null && aiRound === null && (
        <CoachPanel
          file={file} loss={loss} map={map} pros={pros} coaching={coaching} ai={ai} onOpen={onOpen}
          onRound={(n) => {
            onRound(n)
            onTab('rounds')
          }}
        />
      )}
      {tab === 'why' && <>
      <section>
        <h3 className="panel__title">Where the rounds went</h3>
        <dl className="scout-stats">
          {(['attack', 'defense'] as const).map((side) => (
            <div key={side}>
              <dt><GameIcon name={side} size={13} /> {side === 'attack' ? 'Attack' : 'Defense'} rounds won</dt>
              <dd>{loss.facts.round![side][0]} of {loss.facts.round![side][1]}</dd>
            </div>
          ))}
        </dl>
        <div className="loss-stages" role="img" aria-label={STAGES.map((s) => `${phaseLabel(s, 'attack')}: ${rounds(loss.lostAt[s] ?? 0)} lost`).join(', ')}>
          {STAGES.filter((s) => (loss.lostAt[s] ?? 0) > 0).map((s) => (
            <span key={s} data-phase={s} style={{ flexGrow: loss.lostAt[s] }} title={phaseLabel(s, 'attack')}>
              <GameIcon name={s} size={12} /> {loss.lostAt[s]}
            </span>
          ))}
        </div>
        <p className="tac-dim loss-key">
          {STAGES.filter((s) => (loss.lostAt[s] ?? 0) > 0).map((s) => <span key={s} data-phase={s}><i /> {phaseLabel(s, 'attack')}</span>)}
        </p>
        <p className="tac-dim">When the {loss.score[1]} lost rounds ended. Most lost in a row: {loss.streak}.</p>
      </section>

      <section>
        <h3 className="panel__title">Why we lost</h3>
        {bad.length === 0 ? <p className="tac-dim">No single thing stands out. It was close in every part.</p> : (
          <ol className="scout-insights loss-reasons">
            {bad.map((reason) => (
              <li key={reason.key}>
                <button aria-pressed={reason.key === picked?.key} aria-expanded={reason.key === picked?.key} onClick={() => onPick(reason)}>
                  <Cost rounds={reason.cost} />
                  <span>
                    <strong>{REASONS[reason.key].title}</strong>
                    <span className="tac-dim">{reason.count[0]} of {reason.count[1]} {COUNTS[reason.key]}. {usually(reason)}.</span>
                    {isLowSample(reason) && <span className="pill pill--low"><AlertTriangle size={11} aria-hidden /> Low sample</span>}
                  </span>
                </button>
                {reason.key === picked?.key && <Fix loss={loss} map={map} reason={reason} onOpen={onOpen} />}
              </li>
            ))}
          </ol>
        )}
        <p className="tac-dim">The red number is about how many rounds it cost. One round can count in more than one reason.</p>
      </section>

      {good.length > 0 && (
        <section>
          <h3 className="panel__title">What went well</h3>
          <ul className="loss-good">
            {good.map((r) => (
              <li key={r.key}><strong>{REASONS[r.key].good}</strong> <span className="tac-dim">{r.count[0]} of {r.count[1]}. {usually(r)}.{isLowSample(r) && ' Low sample.'}</span></li>
            ))}
          </ul>
        </section>
      )}

      {loss.beatThem.length + loss.ourWins.length > 0 && (
        <section>
          <h3 className="panel__title">Who won on {mapName(loss.map)}</h3>
          <Results heading={`Beat ${loss.against.name}`} results={loss.beatThem} />
          <Results heading={`${own}'s own wins`} results={loss.ourWins} />
        </section>
      )}

      <section>
        <h3 className="panel__title">In all {lost.maps} lost maps of {own}</h3>
        <ol className="loss-always">
          {always.map((r) => (
            <li key={r.key}>
              <strong>{REASONS[r.key].title}</strong>
              <span className="tac-dim">
                {pct(r.count[0], r.count[1])} <SampleCountBadge n={r.count[1]} /> Usual: {pct(r.usual, r.count[1])}.
              </span>
            </li>
          ))}
        </ol>
      </section>

      {map.spots.length > 0 && (
        <button className="tac-back" onClick={() => onOpen(null, picked?.side ?? 'attack')}>
          Plan {mapName(loss.map)} with these agents <ArrowRight size={12} />
        </button>
      )}
      <p className="tac-source">
        Data: GRID, read live from the hackathon's data on GitHub. Usual = all {file.source[loss.league].maps.toLocaleString('en-US')} {loss.league === 'vct' ? 'VCT' : 'Game Changers'} maps in the data,
        {' '}{total(loss.facts, 'round')[1]} rounds here. The steps are general advice, so check them with your coach.
      </p>
      </>}
      </div>
    </div>
  )
}

const pct = (n: number, of: number) => `${Math.round((100 * n) / of)}%`

function Cost({ rounds: n }: { readonly rounds: number }) {
  return <b className="loss-cost" title={`Cost about ${rounds(Math.round(n))}`}>-{Math.max(1, Math.round(n))}</b>
}

function Fix({ loss, map, reason, onOpen }: {
  readonly loss: Loss
  readonly map: MapTactics
  readonly reason: Reason
  readonly onOpen: LossReportProps['onOpen']
}) {
  const info = REASONS[reason.key]
  const fact = detail(loss, reason)
  const spots = proHelp(map, loss, reason)
  return (
    <div className="scout-plan">
      {fact !== null && <p className="loss-fact">{fact}</p>}
      <h4 className="panel__title">How to fix it</h4>
      <ul className="scout-ideas">
        {info.steps.map((step) => <li key={step}><strong>{step}</strong></li>)}
        {spots.map((t) => (
          <li key={t.id}>
            <AgentPortrait agent={t.agent} size={34} />
            <span>
              <strong>{agentName(t.agent)} {abilityName(t.ability)} from {t.place}</strong>
              <span className="tac-dim">
                Pros did this {t.when[info.help!.phase]} times on {reason.side}, {phaseLabel(info.help!.phase, reason.side).toLowerCase()}.
                {!loss.agents.includes(t.agent) && ' We did not have this agent.'}
              </span>
              <button className="tac-back" onClick={() => onOpen(t, reason.side)}>See it on the map <ArrowRight size={12} /></button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function LineupRow({ name, agents, onAgent, enemy = false }: {
  readonly name: string
  readonly agents: readonly string[]
  readonly onAgent: (id: string) => void
  readonly enemy?: boolean
}) {
  return (
    <div className="loss-lineup" data-enemy={enemy}>
      <span className="with-badge"><TeamBadge name={name} size={24} /> {name}</span>
      <Agents>
        {agents.map((id) => (
          <button key={id} aria-label={`Put ${enemy ? 'enemy ' : ''}${agentName(id)} on the map`} title={agentName(id)} onClick={() => onAgent(id)}>
            <AgentPortrait agent={id} size={32} />
          </button>
        ))}
      </Agents>
    </div>
  )
}

const Agents = ({ children }: { readonly children: ReactNode }) => <span className="loss-agents">{children}</span>

function Results({ heading, results }: { readonly heading: string; readonly results: readonly MapResult[] }) {
  if (results.length === 0) return null
  return (
    <>
      <h4 className="loss-heading">{heading}</h4>
      <ul className="loss-results">
        {results.map((r) => (
          <li key={`${r.team} ${r.against} ${r.date}`}>
            <span><TeamBadge name={r.team} size={20} /> <strong>{r.team}</strong> {r.score[0]}-{r.score[1]} <TeamBadge name={r.against} size={20} /> {r.against}</span>
            <span className="tac-dim">{dayText(r.date)}</span>
            <Agents>{r.agents.map((id) => <span key={id} title={agentName(id)}><AgentPortrait agent={id} size={26} /></span>)}</Agents>
          </li>
        ))}
      </ul>
    </>
  )
}
