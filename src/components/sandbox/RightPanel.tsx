import type { ReactNode } from 'react'
import { Play } from 'lucide-react'

import { GameIcon } from '../common/GameIcons.tsx'

export type RightTab = 'live-sim' | 'op-profiler'

interface RightPanelProps {
  readonly tab: RightTab
  readonly onTabChange: (tab: RightTab) => void
  readonly children: ReactNode
}

/** Two tabs only. Match Insights is deliberately cut from MVP scope. */
export function RightPanel(props: RightPanelProps) {
  return (
    <aside className="panel">
      <div className="tabs" role="tablist" aria-label="Analysis">
        <button
          role="tab"
          aria-selected={props.tab === 'live-sim'}
          onClick={() => props.onTabChange('live-sim')}
        >
          <Play size={14} /> Result
        </button>
        <button
          role="tab"
          aria-selected={props.tab === 'op-profiler'}
          onClick={() => props.onTabChange('op-profiler')}
        >
          <GameIcon name="operator" size={15} /> Enemy OP
        </button>
      </div>
      {props.children}
    </aside>
  )
}
