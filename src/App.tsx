import { useCallback, useEffect, useState } from 'react'

import type { Side, Workspace } from './types/tactics.ts'
import type { Cloud } from './data/cloud.ts'
import { loadCloud, loadSharedPlan, NO_CLOUD } from './data/cloud.ts'
import type { SharedPlan } from './components/tactics/saved.ts'
import { readShared } from './components/tactics/saved.ts'
import { TopBar } from './components/TopBar.tsx'
import type { TacticsStart } from './components/tactics/TacticsView.tsx'
import { TacticsView } from './components/tactics/TacticsView.tsx'
import { TeamsView } from './components/teams/TeamsView.tsx'
import { SandboxView } from './components/sandbox/SandboxView.tsx'
import { TimeoutMode } from './components/timeout/TimeoutMode.tsx'
import { HelpModal } from './components/modals/HelpModal.tsx'
import { Toast } from './components/common/Toast.tsx'
import { useToast } from './hooks/useToast.ts'

/** The plan id in a share link, such as `/?plan=…`. */
const LINKED_PLAN = new URLSearchParams(window.location.search).get('plan')

export default function App() {
  const [mode, setMode] = useState<'sandbox' | 'timeout'>('sandbox')
  const [workspace, setWorkspace] = useState<Workspace>(() => {
    if (LINKED_PLAN !== null) return 'tactics'
    const hash = window.location.hash.slice(1)
    // Older links to #scout open Agent tactics, where Scout is now.
    return hash === 'teams' || hash === 'sandbox' ? hash : 'tactics'
  })
  const [tacticsStart, setTacticsStart] = useState<TacticsStart | null>(null)
  const [cloud, setCloud] = useState<Cloud>(NO_CLOUD)
  const [shared, setShared] = useState<SharedPlan | null>(null)
  const [help, setHelp] = useState(false)
  const [side, setSide] = useState<Side>('attack')

  const { toast, show } = useToast()

  const closeShared = useCallback(() => {
    setShared(null)
    // A reload should not open the link's plan again.
    window.history.replaceState(null, '', window.location.pathname + window.location.hash)
  }, [])

  useEffect(() => {
    loadCloud().then(setCloud)
    if (LINKED_PLAN === null) return
    loadSharedPlan(LINKED_PLAN).then(
      (text) => {
        const plan = readShared(text)
        if (plan === null) {
          show('This shared plan is gone', 'error')
          closeShared()
          return
        }
        setSide(plan.side)
        setShared(plan)
      },
      () => show("Shared plan didn't load. Reload the page", 'error'),
    )
  }, [show, closeShared])

  const copyCallout = useCallback(
    (text: string) => {
      navigator.clipboard.writeText(text).then(
        () => show('Copied'),
        () => show('Your browser blocked copy', 'error'),
      )
    },
    [show],
  )

  const openTactics = useCallback(
    (start: TacticsStart, ourSide?: Side) => {
      if (shared !== null) closeShared()
      if (ourSide !== undefined) setSide(ourSide)
      setTacticsStart(start)
      setWorkspace('tactics')
    },
    [shared, closeShared],
  )

  return (
    <div className="app">
      <TopBar
        workspace={workspace}
        onWorkspaceChange={setWorkspace}
        onOpenHelp={() => setHelp(true)}
        onCallTimeout={() => setMode('timeout')}
      />

      {workspace === 'sandbox' && <SandboxView onOpenTactics={openTactics} />}
      {workspace === 'tactics' && (
        <TacticsView
          // A new key starts it again, so a shared plan and your own never mix.
          key={shared === null ? 'own' : 'shared'}
          side={side}
          onSide={setSide}
          start={shared === null ? tacticsStart : null}
          cloud={cloud}
          shared={shared}
          onCloseShared={closeShared}
        />
      )}
      {workspace === 'teams' && <TeamsView onOpenTactics={openTactics} />}

      {mode === 'timeout' && (
        <TimeoutMode
          side={side}
          onExit={() => setMode('sandbox')}
          onCopyCallout={copyCallout}
        />
      )}

      {help && <HelpModal onClose={() => setHelp(false)} />}

      <Toast toast={toast} />
    </div>
  )
}
