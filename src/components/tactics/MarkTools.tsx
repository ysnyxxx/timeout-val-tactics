import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronsLeft, MousePointer2, Pencil, Trash2, Undo2 } from 'lucide-react'

import { AGENT_SKILLS } from '../../data/agentSkills.ts'
import { agentName } from '../../data/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { Tool } from './tools.ts'
import { lineTool } from './tools.ts'

const stroke = (d: string, dashed = false): ReactNode => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 20 19 5" strokeDasharray={dashed ? '3.2 5' : undefined} />
    {d !== '' && <path d={d} />}
  </svg>
)
const HEAD = 'M10.5 4.5H19.5V13.5'

const TOOLS: readonly { id: Exclude<Tool, object>; label: string; icon: ReactNode }[] = [
  { id: 'move', label: 'Pick and move', icon: <MousePointer2 size={18} /> },
  { id: 'go', label: 'Go arrow', icon: stroke(HEAD) },
  { id: 'walk', label: 'Walk arrow', icon: stroke(HEAD, true) },
  { id: 'solid', label: 'Solid line', icon: stroke('') },
  { id: 'dashed', label: 'Dashed line', icon: stroke('', true) },
  { id: 'kill', label: 'Kill', icon: <GameIcon name="kill" size={20} /> },
  { id: 'cross', label: 'X mark', icon: <GameIcon name="cross" size={18} /> },
]

interface MarkToolsProps {
  readonly tool: Tool
  readonly onTool: (tool: Tool) => void
  readonly canUndo: boolean
  readonly onUndo: () => void
  readonly canClear: boolean
  readonly onClear: () => void
}

/** The drawing tools: one button until it is opened. */
export function MarkTools({ tool, onTool, canUndo, onUndo, canClear, onClear }: MarkToolsProps) {
  const [open, setOpen] = useState(false)
  const [agentsOpen, setAgentsOpen] = useState(false)
  const pick = (next: Tool) => {
    setAgentsOpen(false)
    onTool(next)
  }

  if (!open) {
    return (
      <div className="tac-tools">
        <button className="tac-tools__open" onClick={() => setOpen(true)} aria-expanded={false} title="Open drawing tools">
          <Pencil size={16} /> Draw
        </button>
      </div>
    )
  }
  const enemy = typeof tool === 'object' && 'enemy' in tool ? tool.enemy : null
  const ally = typeof tool === 'object' && 'ally' in tool ? tool.ally : null
  const hint =
    ally !== null ? `Click where ${agentName(ally)} stands.`
    : enemy !== null ? `Click where enemy ${agentName(enemy)} stands.`
    : lineTool(tool) !== null ? 'Drag on the map to draw.'
    : tool === 'move' ? null : 'Click the map to add it.'

  return (
    <div className="tac-tools">
      <div className="tac-tools__grid" role="toolbar" aria-label="Drawing tools">
        {TOOLS.map(({ id, label, icon }) => (
          <button key={id} aria-pressed={tool === id && !agentsOpen} aria-label={label} title={label} onClick={() => pick(id)}>{icon}</button>
        ))}
        <button
          className="tac-tools__enemy" aria-pressed={agentsOpen || enemy !== null} aria-expanded={agentsOpen}
          aria-label="Enemy agent" title="Enemy agent"
          onClick={() => {
            onTool('move')
            setAgentsOpen(!agentsOpen)
          }}
        >
          {enemy === null ? <GameIcon name="clutch" size={18} /> : <AgentPortrait agent={enemy} size={24} />}
        </button>
        <button aria-label="Undo" title="Undo" disabled={!canUndo} onClick={onUndo}><Undo2 size={18} /></button>
        <button aria-label="Clear the map" title="Clear the map (undo brings it back)" disabled={!canClear} onClick={onClear}><Trash2 size={18} /></button>
        <button
          className="tac-tools__close" aria-label="Close drawing tools" title="Close drawing tools"
          onClick={() => {
            pick('move')
            setOpen(false)
          }}
        >
          <ChevronsLeft size={16} />
        </button>
      </div>
      {agentsOpen && (
        <div className="tac-tools__agents" role="group" aria-label="Pick an enemy agent">
          {Object.keys(AGENT_SKILLS).sort().map((id) => (
            <button key={id} aria-label={agentName(id)} title={agentName(id)} onClick={() => pick({ enemy: id })}>
              <AgentPortrait agent={id} size={34} />
            </button>
          ))}
        </div>
      )}
      {hint !== null && !agentsOpen && <span className="tac-tools__hint" role="status">{hint}</span>}
    </div>
  )
}
