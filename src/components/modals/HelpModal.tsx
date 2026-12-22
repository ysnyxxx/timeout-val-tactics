import { CircleHelp } from 'lucide-react'

import { Modal } from '../common/Modal.tsx'

const SHORTCUTS: readonly (readonly [string, string])[] = [
  ['Ctrl / Cmd + Z', 'Undo the last placement, move, resize or delete'],
  ['Delete / Backspace', 'Delete the selected utility'],
  ['Space + drag', 'Pan the map canvas'],
  ['Mouse wheel', 'Zoom in and out'],
  ['Spacebar (in Timeout)', 'Pause or resume the 60-second countdown'],
  ['Escape', 'Close a dialog, or cancel the armed utility'],
]

export function HelpModal({ onClose }: { readonly onClose: () => void }) {
  return (
    <Modal title="Help & Shortcuts" icon={<CircleHelp size={17} />} onClose={onClose}>
      <section>
        <h3 className="panel__title">Quick guide</h3>
        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
          <li>Pick an opponent, side and site in the top bar.</li>
          <li>Load a preset, or arm a utility on the left and click the map.</li>
          <li>Drag the smoke and watch the Operator sightline re-clip live.</li>
          <li>
            Use <strong>Hold to Compare</strong> to flash the unblocked baseline.
          </li>
          <li>
            Hit <strong>CALL TIMEOUT [60s]</strong> for the match-day HUD.
          </li>
        </ol>
      </section>

      <section>
        <h3 className="panel__title">Shortcuts</h3>
        <table className="kbd-table">
          <tbody>
            {SHORTCUTS.map(([keys, description]) => (
              <tr key={keys}>
                <td style={{ width: 170 }}>
                  <kbd>{keys}</kbd>
                </td>
                <td>{description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h3 className="panel__title">How to read the map</h3>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.7 }}>
          <li>
            <strong>Solid walls</strong> are full height. <strong>Dashed walls</strong>{' '}
            are half height — a raised observer sees over them.
          </li>
          <li>
            A <strong>dashed utility circle</strong> is on the elevated plane; a solid
            one is at ground level.
          </li>
          <li>
            Only <strong>Smoke</strong> occludes line of sight. Flash and Recon Dart are
            drawn as coverage aids and do not block the raycast.
          </li>
          <li>
            <strong>ANGLE OPEN</strong> over an Operator means your ground smoke does
            not reach that elevated angle.
          </li>
        </ul>
      </section>
    </Modal>
  )
}
