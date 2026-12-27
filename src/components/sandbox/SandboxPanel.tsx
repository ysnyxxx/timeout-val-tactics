import type { ReactNode } from 'react'
import { useRef } from 'react'
import { MapPin, MessageCircleQuestion, Pencil, SquareDashed } from 'lucide-react'

import { AGENT_SKILLS } from '../../data/agentSkills.ts'
import { MAP_IDS } from '../../data/allMaps.ts'
import type { MapGeometry } from '../../data/maps/types.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { mapName } from '../../data/teams.ts'
import type { Side } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { BORDERS_ABOUT, hint } from '../common/hint.ts'
import { SideSwitch } from '../common/SideSwitch.tsx'
import { AbilityIcon } from '../tactics/AbilityIcon.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { MapThumb } from './MapThumb.tsx'

export type Owner = 'ally' | 'enemy'
export interface Layers {
  readonly losses: boolean
  readonly names: boolean
  readonly board: boolean
}

interface SandboxPanelProps {
  readonly mapId: string
  readonly onMap: (id: string) => void
  readonly drawings: Readonly<Record<string, MapGeometry>>
  readonly side: Side
  readonly onSide: (side: Side) => void
  /** Whose agents the pictures put on the map. */
  readonly owner: Owner
  readonly onOwner: (owner: Owner) => void
  /** The agent whose skills are listed. */
  readonly agent: string | null
  readonly onAgent: (agent: string) => void
  /** A skill that waits for a click on the map. */
  readonly armed: string | null
  readonly onSkill: (ability: string) => void
  readonly onDragAgent: (agent: string) => void
  /** What to do next, such as "Click the map". */
  readonly hint: string
  readonly layers: Layers
  readonly onLayers: (change: Partial<Layers>) => void
  /** Enemies left in the clutch being set up, or null. */
  readonly clutch: number | null
  readonly onClutch: (enemies: number | null) => void
  /** Agents on the map. */
  readonly placed: { readonly ally: number; readonly enemy: number }
  readonly borders: boolean
  readonly onBorders: (on: boolean) => void
  /** Hover text for what is on the map. */
  readonly hints: boolean
  readonly onHints: (on: boolean) => void
  /** The list of lost matches, shown under its switch. */
  readonly children: ReactNode
}

const AGENTS = Object.keys(AGENT_SKILLS).sort()

const CLUTCHES = [1, 2, 3, 4, 5] as const

/** What to do next to set up a clutch. */
function clutchStep(enemies: number | null, placed: SandboxPanelProps['placed']): string {
  if (enemies === null) return 'You are the last one alive. Pick how many enemies are left.'
  if (placed.ally === 0) return 'Put your last player on the map.'
  if (placed.enemy < enemies) return `Now put the enemies on the map: ${placed.enemy} of ${enemies}.`
  return 'Ready. Add skills and arrows to plan how to win it.'
}

/** Everything to play with: the map, the side, all agents with their skills, and the layers. */
export function SandboxPanel(props: SandboxPanelProps) {
  const { mapId, drawings, owner, agent, layers, onLayers } = props
  const picker = useRef<HTMLDivElement>(null)
  return (
    <aside className="panel">
      <div className="panel__body">
        <section className="panel__section">
          <h3 className="panel__title">Map</h3>
          <div className="sbx-maps">
            {MAP_IDS.map((id) => (
              <button key={id} aria-pressed={id === mapId} onClick={() => props.onMap(id)}>
                <MapThumb drawing={drawings[id]} size={44} />
                {mapName(id)}
              </button>
            ))}
          </div>
          <div className="sbx-side"><SideSwitch title="Our side" side={props.side} onSide={props.onSide} /></div>
        </section>

        <section className="panel__section sbx-agents" data-guide="agents" data-owner={owner}>
          <h3 className="panel__title">Agents</h3>
          <div className="segmented sbx-wide" role="group" aria-label="Whose agents">
            <button aria-pressed={owner === 'ally'} onClick={() => props.onOwner('ally')}><GameIcon name="combo" size={15} /> Our team</button>
            <button aria-pressed={owner === 'enemy'} onClick={() => props.onOwner('enemy')}><GameIcon name="kill" size={15} /> Enemy</button>
          </div>
          <div className="sbx-faces">
            {AGENTS.map((id) => (
              <button
                key={id} aria-pressed={id === agent} aria-label={agentName(id)} title={agentName(id)} draggable
                onClick={() => props.onAgent(id)}
                onDragStart={(event) => {
                  // Firefox starts a drag only when it carries something.
                  event.dataTransfer.setData('text/plain', id)
                  event.dataTransfer.effectAllowed = 'copy'
                  props.onDragAgent(id)
                }}
              >
                <AgentPortrait agent={id} size={34} />
              </button>
            ))}
          </div>
          {agent !== null && (
            <div className="sbx-skills">
              <strong>{agentName(agent)}</strong>
              <div>
                {AGENT_SKILLS[agent]!.map((id) => (
                  <button key={id} aria-pressed={props.armed === id} aria-label={`Use ${abilityName(id)}`} title={abilityName(id)} onClick={() => props.onSkill(id)}>
                    <AbilityIcon ability={id} size={30} />
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="tac-dim" role="status">{props.hint}</p>
        </section>

        <section className="panel__section">
          <h3 className="panel__title">Clutch</h3>
          <div className="segmented sbx-wide" role="group" aria-label="Set up a clutch">
            {CLUTCHES.map((n) => (
              <button
                key={n} aria-pressed={props.clutch === n} title={`One of us against ${n}`}
                onClick={() => props.onClutch(props.clutch === n ? null : n)}
              >
                1v{n}
              </button>
            ))}
          </div>
          <p className="tac-dim" role="status">{clutchStep(props.clutch, props.placed)}</p>
        </section>

        <section className="panel__section">
          <h3 className="panel__title">Layers</h3>
          <div className="sbx-layers">
            <LayerSwitch icon={<Pencil size={20} />} name="My plan" on={layers.board} onChange={(board) => onLayers({ board })} />
            <LayerSwitch icon={<MapPin size={20} />} name="Place names" on={layers.names} onChange={(names) => onLayers({ names })} />
            <LayerSwitch icon={<SquareDashed size={20} />} name="Borders" about={BORDERS_ABOUT} on={props.borders} onChange={props.onBorders} />
            <LayerSwitch icon={<MessageCircleQuestion size={20} />} name="Hints" on={props.hints} onChange={props.onHints} />
            <LayerSwitch
              icon={<GameIcon name="kill" size={20} />} name="Lost matches" guide="lost" on={layers.losses}
              onChange={(losses) => {
                onLayers({ losses })
                // The list opens at the end of the sidebar, often out of sight.
                requestAnimationFrame(() => picker.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
              }}
            />
          </div>
          {layers.losses && <div ref={picker}>{props.children}</div>}
        </section>
      </div>
    </aside>
  )
}

function LayerSwitch({ icon, name, about, guide, on, onChange }: {
  readonly icon: ReactNode
  readonly name: string
  /** What it shows, for the hint. */
  readonly about?: string
  /** Its name for the step-by-step guide. */
  readonly guide?: string
  readonly on: boolean
  readonly onChange: (on: boolean) => void
}) {
  return (
    <button role="switch" aria-checked={on} data-guide={guide} data-hint={about && hint(name, about)} onClick={() => onChange(!on)}>
      {icon} <span>{name}</span> <em><i aria-hidden /> {on ? 'On' : 'Off'}</em>
    </button>
  )
}
