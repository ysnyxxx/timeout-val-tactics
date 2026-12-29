import { Info } from 'lucide-react'

import { Modal } from '../common/Modal.tsx'

const SHORTCUTS: readonly (readonly [string, string])[] = [
  ['Ctrl / Cmd + Z', 'Undo'],
  ['Delete / Backspace', 'Delete what you picked'],
  ['Drag', 'Move the map'],
  ['Mouse wheel', 'Zoom'],
  ['Escape', 'Close or cancel'],
]

export function InfoModal({ onClose }: { readonly onClose: () => void }) {
  return (
    <Modal title="Shortcuts and credits" icon={<Info size={17} />} onClose={onClose}>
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
          Maps drawn from{' '}
          <a href="https://github.com/SunkenInTime/icarus">Icarus</a>, Copyright 2026 Dara
          Adedeji, Apache License 2.0. Map designs and the agent, skill and gun
          pictures belong to Riot Games. TIMEOUT isn&apos;t endorsed by Riot Games and
          doesn&apos;t reflect the views or opinions of Riot Games or anyone officially
          involved in producing or managing Riot Games properties. Riot Games and all
          associated properties are trademarks or registered trademarks of Riot Games, Inc.
        </p>
      </section>
    </Modal>
  )
}
