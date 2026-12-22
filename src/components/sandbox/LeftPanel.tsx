import {
  Cloud,
  Eye,
  Grid3x3,
  Pin,
  Radar,
  Sparkles,
  Tag,
  Trash2,
  Undo2,
  Waypoints,
  Zap,
} from 'lucide-react'

import type { LayerToggles, SandboxPreset, UtilityKind } from '../../types/tactics.ts'
import { SANDBOX_PRESETS } from '../../data/sampleData.ts'

interface LeftPanelProps {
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
const UTILITIES: readonly { kind: UtilityKind; label: string; Icon: typeof Cloud }[] = [
  { kind: 'smoke', label: 'Smoke', Icon: Cloud },
  { kind: 'flash', label: 'Flash', Icon: Sparkles },
  { kind: 'recon', label: 'Recon Dart', Icon: Radar },
]

const LAYERS: readonly {
  key: keyof LayerToggles
  label: string
  Icon: typeof Eye
}[] = [
  { key: 'opSightlines', label: 'OP Sightlines', Icon: Eye },
  { key: 'castOrigin', label: 'Cast Origin & Aim Cone', Icon: Waypoints },
  { key: 'wallCollision', label: 'Wall Collision Lines', Icon: Grid3x3 },
  { key: 'calloutNames', label: 'Callout Names', Icon: Tag },
]

export function LeftPanel(props: LeftPanelProps) {
  return (
    <aside className="panel">
      <div className="panel__body">
        <section className="panel__section">
          <button
            className="cta-auto cta-auto--block"
            onClick={props.onAutoCounter}
            disabled={props.autoCounterBusy}
            title="Solve for the utility placement that takes this angle away"
          >
            <Zap size={16} /> Auto-Counter OP
          </button>
          <p className="panel__hint">
            Searches real placements with the same raycast the panel uses.
          </p>
        </section>

        <section className="panel__section">
          <h3 className="panel__title">Utility</h3>
          <div className="stack">
            {UTILITIES.map(({ kind, label, Icon }) => {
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
                      ? `No ${label} charges left - clear or delete one first`
                      : `Click to arm, then click the map to place a ${label}`
                  }
                >
                  <Icon size={15} />
                  {label}
                  <span className="util-btn__count">{left} left</span>
                </button>
              )
            })}
          </div>
          <p style={{ fontSize: 11, color: 'var(--fg-2)', margin: '7px 0 0', lineHeight: 1.5 }}>
            {props.armed === null
              ? 'Select a utility, then click the map to place it. Drag to move.'
              : `Click the map to place a ${props.armed}. Press Escape to cancel.`}
          </p>
        </section>

        <section className="panel__section">
          <h3 className="panel__title">Layers</h3>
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
          <h3 className="panel__title">Presets</h3>
          <div className="stack">
            {SANDBOX_PRESETS.map((preset) => (
              <button
                key={preset.id}
                className="util-btn"
                aria-pressed={props.activePresetId === preset.id}
                onClick={() => props.onLoadPreset(preset)}
                title={preset.description}
              >
                {preset.name}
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
              title="Undo the last placement, move, resize or delete (Ctrl+Z)"
            >
              <Undo2 size={15} /> Undo
              <span className="util-btn__count">Ctrl+Z</span>
            </button>
            <button
              className="util-btn"
              onClick={props.onClear}
              disabled={!props.hasUtility}
              title="Remove all placed utility (undoable)"
            >
              <Trash2 size={15} /> Clear Utility
            </button>
            <button
              className="util-btn"
              onClick={props.onPinToTimeout}
              disabled={!props.hasUtility}
              title="Save this setup as the active recommendation for Timeout mode"
            >
              <Pin size={15} /> Pin to Timeout
            </button>
          </div>
        </section>
      </div>
    </aside>
  )
}
