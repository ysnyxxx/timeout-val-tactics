import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronsLeft, MousePointer2, Pencil, Trash2, Undo2 } from 'lucide-react'

import { AGENT_SKILLS } from '../../data/agentSkills.ts'
import { agentName } from '../../data/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { Effect, MarkColor } from './board.ts'
import { EFFECT_SIZES, MARK_COLORS } from './board.ts'
import { EFFECT_ICONS, EFFECT_NAMES } from './effects.ts'
import type { Tool } from './tools.ts'
import { effectTool, lineTool } from './tools.ts'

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
  /** The colour of what is drawn next, or of the picked drawing. Null is the normal colour. */
  readonly color: MarkColor | null
  readonly onColor: (color: MarkColor | null) => void
  readonly canUndo: boolean
  readonly onUndo: () => void
  readonly canClear: boolean
  readonly onClear: () => void
}

/** The drawing tools: one button until it is opened. */
export function MarkTools({ tool, onTool, color, onColor, canUndo, onUndo, canClear, onClear }: MarkToolsProps) {
  const [open, setOpen] = useState(false)
  const [picker, setPicker] = useState<'agents' | 'skills' | null>(null)
  const pick = (next: Tool) => {
    setPicker(null)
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
  const effect = effectTool(tool)
  const skillPicked = effect !== null || tool === 'wall'
  const hint =
    ally !== null ? `Click where ${agentName(ally)} stands.`
    : enemy !== null ? `Click where enemy ${agentName(enemy)} stands.`
    : effect !== null ? `Click where the enemy ${EFFECT_NAMES[effect].toLowerCase()} lands.`
    : tool === 'wall' ? 'Drag to draw the enemy wall.'
    : lineTool(tool) !== null ? 'Drag on the map to draw.'
    : tool === 'move' ? null : 'Click the map to add it.'

  return (
    <div className="tac-tools">
      <div className="tac-tools__grid" role="toolbar" aria-label="Drawing tools">
        {TOOLS.map(({ id, label, icon }) => (
          <button key={id} aria-pressed={tool === id && picker === null} aria-label={label} title={label} onClick={() => pick(id)}>{icon}</button>
        ))}
        <button
          className="tac-tools__enemy" aria-pressed={picker === 'agents' || (picker === null && enemy !== null)} aria-expanded={picker === 'agents'}
          aria-label="Enemy agent" title="Enemy agent"
          onClick={() => {
            onTool('move')
            setPicker(picker === 'agents' ? null : 'agents')
          }}
        >
          {enemy === null ? <GameIcon name="clutch" size={18} /> : <AgentPortrait agent={enemy} size={24} />}
        </button>
        <button
          className="tac-tools__enemy" aria-pressed={picker === 'skills' || (picker === null && skillPicked)} aria-expanded={picker === 'skills'}
          aria-label="Enemy skill" title="Enemy skill, like smoke or fire"
          onClick={() => {
            onTool('move')
            setPicker(picker === 'skills' ? null : 'skills')
          }}
        >
          <GameIcon name={effect !== null ? EFFECT_ICONS[effect] : tool === 'wall' ? 'wall' : 'smoke'} size={19} />
        </button>
        <button aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={onUndo}><Undo2 size={18} /></button>
        <button aria-label="Clear the map" title="Clear the map (undo brings it back)" disabled={!canClear} onClick={onClear}><Trash2 size={18} /></button>
        <div className="tac-tools__colors" role="group" aria-label="Color">
          <button
            style={{ background: `linear-gradient(105deg, #fff 50%, var(--tac-enemy) 50%)` }} aria-pressed={color === null} aria-label="Normal colors"
            title="Normal colors: white lines, red enemies" onClick={() => onColor(null)}
          />
          {(Object.keys(MARK_COLORS) as MarkColor[]).map((id) => (
            <button key={id} style={{ background: MARK_COLORS[id] }} aria-pressed={color === id} aria-label={id} title={`Draw in ${id}`} onClick={() => onColor(id)} />
          ))}
        </div>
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
      {picker === 'skills' && (
        <div className="tac-tools__skills" role="group" aria-label="Pick an enemy skill">
          {(Object.keys(EFFECT_SIZES) as Effect[]).map((id) => (
            <button key={id} onClick={() => pick(id)}><GameIcon name={EFFECT_ICONS[id]} size={18} /> {EFFECT_NAMES[id]}</button>
          ))}
          <button onClick={() => pick('wall')}><GameIcon name="wall" size={18} /> Wall</button>
        </div>
      )}
      {picker === 'agents' && (
        <div className="tac-tools__agents" role="group" aria-label="Pick an enemy agent">
          {Object.keys(AGENT_SKILLS).sort().map((id) => (
            <button key={id} aria-label={agentName(id)} title={agentName(id)} onClick={() => pick({ enemy: id })}>
              <AgentPortrait agent={id} size={34} />
            </button>
          ))}
        </div>
      )}
      {hint !== null && picker === null && (
        <div className="tac-tools__hint">
          <span role="status">{hint}</span>
        </div>
      )}
    </div>
  )
}
