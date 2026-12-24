import { CircleHelp } from 'lucide-react'

import { Modal } from '../common/Modal.tsx'

const SHORTCUTS: readonly (readonly [string, string])[] = [
  ['Ctrl / Cmd + Z', 'Undo'],
  ['Delete / Backspace', 'Delete what you picked'],
  ['Drag', 'Move the map'],
  ['Mouse wheel', 'Zoom'],
  ['Spacebar (in Timeout)', 'Pause the timer'],
  ['Escape', 'Close or cancel'],
]

export function HelpModal({ onClose }: { readonly onClose: () => void }) {
  return (
    <Modal title="Help" icon={<CircleHelp size={17} />} onClose={onClose}>
      <section>
        <h3 className="panel__title">How to use</h3>
        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
          <li><strong>Agent tactics</strong>: pick a map and your agents to see where pros use their skills. Pick a team in the Enemies tab to see what they do most.</li>
          <li><strong>Sandbox</strong>: a playground. Pick any map, put agents and skills on it, and draw. Turn on Lost matches to see why Cloud9 lost and how to fix it.</li>
          <li><strong>Teams</strong>: see each team's players, maps and wins.</li>
          <li>Press <strong>CALL TIMEOUT [60s]</strong> during a match.</li>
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
