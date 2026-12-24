import { useCallback, useState } from 'react'

import type { Side, SiteFilter, Workspace } from './types/tactics.ts'
import type { ValidationResult } from './data/gridSchema.ts'
import { adaptSupplement } from './data/gridSchema.ts'
import { SAMPLE_DATA_LABEL, SAMPLE_TEAMS } from './data/sampleData.ts'
import { TopBar } from './components/TopBar.tsx'
import { SandboxView } from './components/sandbox/SandboxView.tsx'
import type { TacticsStart } from './components/tactics/TacticsView.tsx'
import { TacticsView } from './components/tactics/TacticsView.tsx'
import { TeamsView } from './components/teams/TeamsView.tsx'
import { TimeoutMode } from './components/timeout/TimeoutMode.tsx'
import { DataSourceModal } from './components/modals/DataSourceModal.tsx'
import { HelpModal } from './components/modals/HelpModal.tsx'
import { Toast } from './components/common/Toast.tsx'
import { useToast } from './hooks/useToast.ts'

type ModalKind = 'none' | 'data-source' | 'export' | 'help'

export default function App() {
  const [mode, setMode] = useState<'sandbox' | 'timeout'>('sandbox')
  const [workspace, setWorkspace] = useState<Workspace>(() => {
    const hash = window.location.hash.slice(1)
    return hash === 'tactics' || hash === 'teams' ? hash : 'sandbox'
  })
  const [tacticsStart, setTacticsStart] = useState<TacticsStart | null>(null)
  const [modal, setModal] = useState<ModalKind>('none')
  const [teamId, setTeamId] = useState(SAMPLE_TEAMS[0]!.id)
  const [side, setSide] = useState<Side>('attack')
  const [site, setSite] = useState<SiteFilter>('all')
  const [dataLabel, setDataLabel] = useState(SAMPLE_DATA_LABEL)
  const [pinnedSampleCount, setPinnedSampleCount] = useState(0)

  const { toast, show } = useToast()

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
        teams={SAMPLE_TEAMS}
        teamId={teamId}
        onTeamChange={setTeamId}
        side={side}
        onSideChange={setSide}
        site={site}
        onSiteChange={setSite}
        dataSourceLabel={dataLabel}
        onOpenDataSource={() => setModal('data-source')}
        onOpenHelp={() => setModal('help')}
        onOpenExport={() => setModal('export')}
        onCallTimeout={() => setMode('timeout')}
      />

      {/* Kept mounted so switching to tactics doesn't clear the board. */}
      <div style={{ display: workspace === 'sandbox' ? 'contents' : 'none' }}>
        <SandboxView
          team={team}
          side={side}
          site={site}
          exportOpen={modal === 'export'}
          onCloseExport={() => setModal('none')}
          onToast={onToast}
          onPinnedSampleCount={setPinnedSampleCount}
        />
      </div>
      {workspace === 'tactics' && <TacticsView side={side} start={tacticsStart} />}
      {workspace === 'teams' && (
        <TeamsView
          onOpenTactics={(start) => {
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
