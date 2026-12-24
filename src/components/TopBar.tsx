import type { ReactNode } from 'react'
import { CircleHelp, Crosshair, Map as MapIcon, Timer, Trophy } from 'lucide-react'

import type { Workspace } from '../types/tactics.ts'
import { GameIcon } from './common/GameIcons.tsx'

interface TopBarProps {
  readonly workspace: Workspace
  readonly onWorkspaceChange: (workspace: Workspace) => void
  readonly onOpenHelp: () => void
  readonly onCallTimeout: () => void
}

const SCREENS: readonly { readonly id: Workspace; readonly label: string; readonly icon: ReactNode }[] = [
  { id: 'tactics', label: 'Agent tactics', icon: <GameIcon name="combo" size={15} /> },
  { id: 'sandbox', label: 'Sandbox', icon: <MapIcon size={15} /> },
  { id: 'teams', label: 'Teams', icon: <Trophy size={15} /> },
]

/** The same on every screen, so nothing moves on a switch. Choices of one screen belong in its sidebar. */
export function TopBar({ workspace, onWorkspaceChange, onOpenHelp, onCallTimeout }: TopBarProps) {
  return (
    <header className="topbar">
      <span className="topbar__logo">
        <span className="topbar__logo-mark">
          <Crosshair size={17} />
        </span>
        TIMEOUT
      </span>

      <nav className="segmented topbar__screens" aria-label="Screens">
        {SCREENS.map(({ id, label, icon }) => (
          <button key={id} aria-pressed={workspace === id} onClick={() => onWorkspaceChange(id)}>
            {icon} {label}
          </button>
        ))}
      </nav>

      <span className="topbar__spacer" />

      <button onClick={onOpenHelp} aria-label="Help" title="Help">
        <CircleHelp size={15} />
      </button>

      <button className="cta-timeout" onClick={onCallTimeout}>
        <Timer size={16} /> CALL TIMEOUT [60s]
      </button>
    </header>
  )
}
