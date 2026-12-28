import { CircleHelp } from 'lucide-react'

import { Modal } from '../common/Modal.tsx'

const SHORTCUTS: readonly (readonly [string, string])[] = [
  ['Ctrl / Cmd + Z', 'Undo'],
  ['Delete / Backspace', 'Delete the picked skill'],
  ['Space + drag', 'Move the map'],
  ['Mouse wheel', 'Zoom'],
  ['Spacebar (in Timeout)', 'Pause the timer'],
  ['Escape', 'Close or cancel'],
]

export function HelpModal({ onClose, onGuide }: { readonly onClose: () => void; readonly onGuide: () => void }) {
  return (
    <Modal title="Help" icon={<CircleHelp size={17} />} onClose={onClose}>
      <section>
        <h3 className="panel__title">How to use</h3>
        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
          <li><strong>Scout</strong>: pick a team and a map. The cards say what they do most and what to do about it.</li>
          <li>Press <strong>Counter this</strong> on a habit. Drag the smoke, change our agents, or play away from it.</li>
          <li>Press <strong>Send to Call Timeout</strong> to keep the plan.</li>
          <li>Press <strong>CALL TIMEOUT [60s]</strong> during a match, and pick what hurts.</li>
          <li><strong>Match plan</strong> puts it all on one page to print.</li>
          <li><strong>Sandbox</strong> is for practice. It uses example data on Ascent.</li>
        </ol>
        <button className="tac-back" style={{ marginTop: 9 }} onClick={onGuide}>Show the 3 steps again</button>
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
            Turn on <strong>Walls</strong> to see what blocks view.{' '}
            <strong>Dashed yellow</strong> is low cover. Players up high see over it.
          </li>
          <li><strong>Dashed circle</strong> = raised. Solid circle = on the ground.</li>
          <li>Only <strong>Smoke</strong> blocks view.</li>
          <li><strong>CAN SEE YOU</strong> = your smoke is too low for that OP.</li>
        </ul>
      </section>

      <section>
        <h3 className="panel__title">Credits</h3>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
          Map from{' '}
          <a href="https://github.com/SunkenInTime/icarus">Icarus</a>, Copyright 2026 Dara
          Adedeji, Apache License 2.0. TIMEOUT isn&apos;t endorsed by Riot Games and
          doesn&apos;t reflect the views or opinions of Riot Games or anyone officially
          involved in producing or managing Riot Games properties. Riot Games and all
          associated properties are trademarks or registered trademarks of Riot Games, Inc.
        </p>
      </section>
    </Modal>
  )
}
