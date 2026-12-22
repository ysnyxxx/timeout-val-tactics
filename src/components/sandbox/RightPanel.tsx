import type { ReactNode } from 'react'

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
          Live Sim
        </button>
        <button
          role="tab"
          aria-selected={props.tab === 'op-profiler'}
          onClick={() => props.onTabChange('op-profiler')}
        >
          OP Profiler
        </button>
      </div>
      {props.children}
    </aside>
  )
}
