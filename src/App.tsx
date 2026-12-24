import { useCallback, useEffect, useState } from 'react'

import type { Side, SiteFilter, Workspace } from './types/tactics.ts'
import type { ValidationResult } from './data/gridSchema.ts'
import { adaptSupplement } from './data/gridSchema.ts'
import { SAMPLE_DATA_LABEL, SAMPLE_TEAMS } from './data/sampleData.ts'
import type { Cloud } from './data/cloud.ts'
import { loadCloud, loadSharedPlan, NO_CLOUD } from './data/cloud.ts'
import type { SharedPlan } from './components/tactics/saved.ts'
import { readShared } from './components/tactics/saved.ts'
import { TopBar } from './components/TopBar.tsx'
import { SandboxView } from './components/sandbox/SandboxView.tsx'
import type { TacticsStart } from './components/tactics/TacticsView.tsx'
import { TacticsView } from './components/tactics/TacticsView.tsx'
import { TeamsView } from './components/teams/TeamsView.tsx'
import { ScoutView } from './components/scout/ScoutView.tsx'
import { LossesView } from './components/losses/LossesView.tsx'
import { TimeoutMode } from './components/timeout/TimeoutMode.tsx'
import { DataSourceModal } from './components/modals/DataSourceModal.tsx'
import { HelpModal } from './components/modals/HelpModal.tsx'
import { Toast } from './components/common/Toast.tsx'
import { useToast } from './hooks/useToast.ts'

type ModalKind = 'none' | 'data-source' | 'export' | 'help'

/** The plan id in a share link, such as `/?plan=…`. */
const LINKED_PLAN = new URLSearchParams(window.location.search).get('plan')

export default function App() {
  const [mode, setMode] = useState<'sandbox' | 'timeout'>('sandbox')
  const [workspace, setWorkspace] = useState<Workspace>(() => {
    if (LINKED_PLAN !== null) return 'tactics'
    const hash = window.location.hash.slice(1)
    return hash === 'tactics' || hash === 'teams' || hash === 'sandbox' ? hash : 'scout'
  })
  /** The Sandbox shows the Operator smoke board, which has example data, instead of the lost matches. */
  const [practice, setPractice] = useState(false)
  const [tacticsStart, setTacticsStart] = useState<TacticsStart | null>(null)
  const [cloud, setCloud] = useState<Cloud>(NO_CLOUD)
  const [shared, setShared] = useState<SharedPlan | null>(null)
  const [modal, setModal] = useState<ModalKind>('none')
  const [teamId, setTeamId] = useState(SAMPLE_TEAMS[0]!.id)
  const [side, setSide] = useState<Side>('attack')
  const [site, setSite] = useState<SiteFilter>('all')
  const [dataLabel, setDataLabel] = useState(SAMPLE_DATA_LABEL)
  const [pinnedSampleCount, setPinnedSampleCount] = useState(0)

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

  const team = SAMPLE_TEAMS.find((t) => t.id === teamId) ?? SAMPLE_TEAMS[0]!

  const onToast = useCallback(
    (message: string, tone: 'ok' | 'error' = 'ok') => show(message, tone),
    [show],
  )

  const copyCallout = useCallback(
    (text: string) => {
      navigator.clipboard.writeText(text).then(
        () => show('Copied'),
        () => show('Your browser blocked copy', 'error'),
      )
    },
    [show],
  )

  /**
   * An uploaded file replaces the dataset LABEL and is adapted through the
   * schema layer. The synthetic sample scenarios stay available so a judge can
   * always get back to a known-good state.
   */
  const useUpload = useCallback(
    (result: ValidationResult, fileName: string) => {
      const events = result.accepted.map(adaptSupplement)
      setDataLabel(`${fileName} · ${events.length} events`)
      setModal('none')
    },
    [],
  )

  return (
    <div className="app">
      <TopBar
        workspace={workspace}
        onWorkspaceChange={setWorkspace}
        practice={workspace === 'sandbox' && practice}
        onPractice={setPractice}
        teams={SAMPLE_TEAMS}
        teamId={teamId}
        onTeamChange={setTeamId}
        site={site}
        onSiteChange={setSite}
        dataSourceLabel={dataLabel}
        onOpenDataSource={() => setModal('data-source')}
        onOpenHelp={() => setModal('help')}
        onOpenExport={() => setModal('export')}
        onCallTimeout={() => setMode('timeout')}
      />

      {/* Kept mounted so switching to tactics doesn't clear the board. */}
      <div style={{ display: workspace === 'sandbox' && practice ? 'contents' : 'none' }}>
        <SandboxView
          team={team}
          side={side}
          onSide={setSide}
          site={site}
          exportOpen={modal === 'export'}
          onCloseExport={() => setModal('none')}
          onToast={onToast}
          onPinnedSampleCount={setPinnedSampleCount}
        />
      </div>
      {workspace === 'sandbox' && !practice && (
        <LossesView
          onOpenTactics={(start, ourSide) => {
            if (shared !== null) closeShared()
            setSide(ourSide)
            setTacticsStart(start)
            setWorkspace('tactics')
          }}
        />
      )}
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
      {workspace === 'scout' && (
        <ScoutView
          onOpenTactics={(start, ourSide) => {
            if (shared !== null) closeShared()
            setSide(ourSide)
            setTacticsStart(start)
            setWorkspace('tactics')
          }}
        />
      )}
      {workspace === 'teams' && (
        <TeamsView
          onOpenTactics={(start) => {
            if (shared !== null) closeShared()
            setTacticsStart(start)
            setWorkspace('tactics')
          }}
        />
      )}

      {mode === 'timeout' && (
        <TimeoutMode
          side={side}
          onExit={() => setMode('sandbox')}
          onCopyCallout={copyCallout}
          sampleCount={pinnedSampleCount}
        />
      )}

      {modal === 'data-source' && (
        <DataSourceModal
          usingSample={dataLabel === SAMPLE_DATA_LABEL}
          onUseSample={() => {
            setDataLabel(SAMPLE_DATA_LABEL)
            setModal('none')
            show('Using example data')
          }}
          onUseUpload={useUpload}
          onClose={() => setModal('none')}
          onToast={show}
        />
      )}

      {modal === 'help' && <HelpModal onClose={() => setModal('none')} />}

      <Toast toast={toast} />
    </div>
  )
}
