import type { ReactNode } from 'react'
import { MousePointerClick, Pencil, Sparkles } from 'lucide-react'

import { abilityName, agentName } from '../../data/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AbilityIcon } from '../tactics/AbilityIcon.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import type { AgentMark, Board } from '../tactics/board.ts'
import { isAgentMark } from '../tactics/board.ts'
import { ownerOf } from '../tactics/plan.ts'

interface BoardPanelProps {
  readonly mapName: string
  readonly board: Board
  readonly onMark: (id: string) => void
  readonly onSkill: (id: string) => void
  readonly onLosses: () => void
  /** Not given while the AI is off. */
  readonly onAsk?: () => void
}

/** What is on the map, or how to start when it is empty. */
export function BoardPanel({ mapName, board, onMark, onSkill, onLosses, onAsk }: BoardPanelProps) {
  const agents = board.marks.filter(isAgentMark)
  const drawn = board.marks.length - agents.length
  const team = (kind: AgentMark['kind']) => agents.filter((mark) => mark.kind === kind)
  const lossButton = (
    <>
      <button className="sbx-start__losses" onClick={onLosses}>
        <GameIcon name="kill" size={18} /> Show Cloud9&apos;s lost matches
      </button>
      {onAsk !== undefined && (
        <button className="sbx-start__losses sbx-start__ai" onClick={onAsk}>
          <Sparkles size={17} aria-hidden /> Ask AI about a lost match
        </button>
      )}
    </>
  )
  if (board.marks.length + board.plan.length === 0) {
    return (
      <div className="sbx-start">
        <h2>Your playground on {mapName}</h2>
        <Step icon={<MousePointerClick size={20} />} title="Put agents down">Click an agent on the left, then the map. Or drag it there.</Step>
        <Step icon={<GameIcon name="smoke" size={20} />} title="Try skills">Click a skill to see how far it goes. Drag it to aim.</Step>
        <Step icon={<Pencil size={18} />} title="Draw your plan">Open Draw on the map for arrows, kills and enemy skills.</Step>
        {lossButton}
      </div>
    )
  }
  const row = (mark: AgentMark) => (
    <li key={mark.id} data-owner={mark.kind}>
      <button onClick={() => onMark(mark.id)}>
        <AgentPortrait agent={mark.agent} size={38} /> <strong>{agentName(mark.agent)}</strong>
      </button>
      <span>
        {board.plan.filter((item) => ownerOf(item) === mark.id).map((item) => (
          <button key={item.id} aria-label={abilityName(item.ability)} title={abilityName(item.ability)} onClick={() => onSkill(item.id)}>
            <AbilityIcon ability={item.ability} size={26} />
          </button>
        ))}
      </span>
    </li>
  )
  return (
    <div className="sbx-board">
      <h2>On {mapName}</h2>
      {(['ally', 'enemy'] as const).map((kind) => team(kind).length > 0 && (
        <section key={kind}>
          <h3 className="panel__title">{kind === 'ally' ? 'Our team' : 'Enemy'} ({team(kind).length})</h3>
          <ul>{team(kind).map(row)}</ul>
        </section>
      ))}
      {drawn > 0 && <p className="tac-dim"><Pencil size={13} /> {drawn} {drawn === 1 ? 'drawing' : 'drawings'} on the map</p>}
      {lossButton}
    </div>
  )
}

function Step({ icon, title, children }: { readonly icon: ReactNode; readonly title: string; readonly children: ReactNode }) {
  return (
    <div className="sbx-step">
      <span>{icon}</span>
      <p><strong>{title}</strong>{children}</p>
    </div>
  )
}
