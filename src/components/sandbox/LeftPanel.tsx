import {
  Eye,
  Grid3x3,
  Pin,
  Tag,
  Trash2,
  Undo2,
  Waypoints,
  Zap,
} from 'lucide-react'

import type { LayerToggles, SandboxPreset, Side, UtilityKind } from '../../types/tactics.ts'
import { SANDBOX_PRESETS } from '../../data/sampleData.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { SideSwitch } from '../common/SideSwitch.tsx'

interface LeftPanelProps {
  readonly side: Side
  readonly onSide: (side: Side) => void
  readonly armed: UtilityKind | null
  readonly onArm: (kind: UtilityKind | null) => void
  readonly remaining: Readonly<Record<UtilityKind, number>>
  readonly layers: LayerToggles
  readonly onToggleLayer: (key: keyof LayerToggles) => void
  readonly activePresetId: string | null
  readonly onLoadPreset: (preset: SandboxPreset) => void
  readonly canUndo: boolean
  readonly onUndo: () => void
  readonly onClear: () => void
  readonly hasUtility: boolean
  readonly onPinToTimeout: () => void
  readonly onAutoCounter: () => void
  readonly autoCounterBusy: boolean
}

/** Molt/Delay is deliberately absent - it is cut from MVP scope. */
const UTILITIES: readonly { kind: UtilityKind; label: string }[] = [
  { kind: 'smoke', label: 'Smoke' },
  { kind: 'flash', label: 'Flash' },
  { kind: 'recon', label: 'Recon Dart' },
]

const LAYERS: readonly {
  key: keyof LayerToggles
  label: string
  Icon: typeof Eye
}[] = [
  { key: 'opSightlines', label: 'OP view', Icon: Eye },
  { key: 'castOrigin', label: 'Past skill use', Icon: Waypoints },
  { key: 'wallCollision', label: 'Walls', Icon: Grid3x3 },
  { key: 'calloutNames', label: 'Place names', Icon: Tag },
]

export function LeftPanel(props: LeftPanelProps) {
  return (
    <aside className="panel">
      <div className="panel__body">
        <section className="panel__section">
          <SideSwitch title="Your side" side={props.side} onSide={props.onSide} />
        </section>

        <section className="panel__section">
          <button
            className="cta-auto cta-auto--block"
            onClick={props.onAutoCounter}
            disabled={props.autoCounterBusy}
            title="Find the best smoke to block this OP"
          >
            <Zap size={16} /> Auto-Counter OP
          </button>
          <p className="panel__hint">
            Finds the best smoke for you.
          </p>
        </section>

        <section className="panel__section">
          <h3 className="panel__title">Skills</h3>
          <div className="stack">
            {UTILITIES.map(({ kind, label }) => {
              const left = props.remaining[kind]
              const armed = props.armed === kind
              return (
                <button
                  key={kind}
                  className="util-btn"
                  aria-pressed={armed}
                  disabled={left <= 0 && !armed}
                  onClick={() => props.onArm(armed ? null : kind)}
                  title={
                    left <= 0
                      ? `No ${label} left`
                      : `Pick, then click the map`
                  }
                >
                  <GameIcon name={kind} size={18} />
                  {label}
                  <span className="util-btn__count">{left} left</span>
                </button>
              )
            })}
          </div>
          <p style={{ fontSize: 11, color: 'var(--fg-2)', margin: '7px 0 0', lineHeight: 1.5 }}>
            {props.armed === null
              ? 'Pick a skill, then click the map. Drag to move.'
              : 'Click the map to place it. Esc to cancel.'}
          </p>
        </section>

        <section className="panel__section">
          <h3 className="panel__title">Show on map</h3>
          <div className="stack">
            {LAYERS.map(({ key, label, Icon }) => (
              <button
                key={key}
                className="toggle-row"
                aria-pressed={props.layers[key]}
                onClick={() => props.onToggleLayer(key)}
              >
                <Icon size={14} />
                {label}
                <span className="toggle-row__state">
                  {props.layers[key] ? 'ON' : 'OFF'}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel__section">
          <h3 className="panel__title">Setups</h3>
          <div className="stack">
            {SANDBOX_PRESETS.map((preset) => (
              <button
                key={preset.id}
                className="util-btn"
                aria-pressed={props.activePresetId === preset.id}
                onClick={() => props.onLoadPreset(preset)}
                title={preset.description}
              >
                <GameIcon name={preset.side} /> {preset.name}
              </button>
            ))}
          </div>
        </section>

        <section className="panel__section">
          <h3 className="panel__title">Actions</h3>
          <div className="stack">
            <button
              className="util-btn"
              onClick={props.onUndo}
              disabled={!props.canUndo}
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={15} /> Undo
              <span className="util-btn__count">Ctrl+Z</span>
            </button>
            <button
              className="util-btn"
              onClick={props.onClear}
              disabled={!props.hasUtility}
              title="Remove all skills"
            >
              <Trash2 size={15} /> Clear all
            </button>
            <button
              className="util-btn"
              onClick={props.onPinToTimeout}
              disabled={!props.hasUtility}
              title="Use this setup in the timeout"
            >
              <Pin size={15} /> Save for timeout
            </button>
          </div>
        </section>
      </div>
    </aside>
  )
}
