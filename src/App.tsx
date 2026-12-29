import { useCallback, useEffect, useRef, useState } from 'react'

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
import { Guide } from './components/guide/Guide.tsx'
import { guideSteps } from './components/guide/steps.ts'
import { InfoModal } from './components/modals/InfoModal.tsx'
import { useFirstVisit } from './components/common/hint.ts'
import { Toast } from './components/common/Toast.tsx'
import { useToast } from './hooks/useToast.ts'

/** The plan id in a share link, such as `/?plan=…`. */
const LINKED_PLAN = new URLSearchParams(window.location.search).get('plan')

export default function App() {
  const [workspace, setWorkspace] = useState<Workspace>(() => {
    if (LINKED_PLAN !== null) return 'tactics'
    const hash = window.location.hash.slice(1)
    // Older links to #scout open Agent tactics, where Scout is now.
    return hash === 'teams' || hash === 'sandbox' ? hash : 'tactics'
  })
  const [tacticsStart, setTacticsStart] = useState<TacticsStart | null>(null)
  const [cloud, setCloud] = useState<Cloud>(NO_CLOUD)
  const [shared, setShared] = useState<SharedPlan | null>(null)
  const [info, setInfo] = useState(false)
  const [firstVisit, setFirstVisit] = useFirstVisit()
  // Someone with a share link came to see the plan, so the guide waits for their next visit.
  const [guideStep, setGuideStep] = useState<number | null>(firstVisit && LINKED_PLAN === null ? 0 : null)
  /** The screen the guide was started on. It goes back there at the end. */
  const guideFrom = useRef(workspace)
  const steps = guideSteps(cloud.coach)
  const lostTab = guideStep === null ? undefined : steps[guideStep]!.lostTab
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

  const openTactics = useCallback(
    (start: TacticsStart, ourSide?: Side) => {
      if (shared !== null) closeShared()
      if (ourSide !== undefined) setSide(ourSide)
      setTacticsStart(start)
      setWorkspace('tactics')
    },
    [shared, closeShared],
  )

  const goToStep = (step: number | null) => {
    setGuideStep(step)
    if (step === null) setFirstVisit(false)
    // The first and the last step fit any screen.
    const screen = step === null ? guideFrom.current : steps[step]!.screen
    if (screen !== undefined) setWorkspace(screen)
  }

  return (
    <div className="app" inert={guideStep !== null}>
      <TopBar
        workspace={workspace}
        onWorkspaceChange={setWorkspace}
        onOpenInfo={() => setInfo(true)}
        onPlayGuide={() => {
          guideFrom.current = workspace
          goToStep(0)
        }}
      />

      {/* For the guide's sample match a second Sandbox opens, so nothing changes in the person's own. */}
      {workspace === 'sandbox' && <SandboxView key={lostTab === undefined ? 'own' : 'sample'} sample={lostTab} onOpenTactics={openTactics} />}
      {workspace === 'tactics' && (
        <TacticsView
          // A new key starts it again, so a shared plan and your own never mix.
          key={shared === null ? 'own' : 'shared'}
          side={side}
          onSide={setSide}
          start={shared === null ? tacticsStart : null}
          cloud={cloud}
          guiding={guideStep !== null}
          shared={shared}
          onCloseShared={closeShared}
        />
      )}
      {workspace === 'teams' && <TeamsView onOpenTactics={openTactics} />}

      {info && <InfoModal onClose={() => setInfo(false)} />}

      <Toast toast={toast} />

      {/* Drawn outside this element, so it still works while the app is inert. */}
      <Guide steps={steps} step={guideStep} onStep={goToStep} />
    </div>
  )
}
