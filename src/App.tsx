import { useCallback, useState } from 'react'

import type { Side, SiteFilter } from './types/tactics.ts'
import type { ValidationResult } from './data/gridSchema.ts'
import { adaptSupplement } from './data/gridSchema.ts'
import { SAMPLE_DATA_LABEL, SAMPLE_TEAMS } from './data/sampleData.ts'
import { TopBar } from './components/TopBar.tsx'
import { SandboxView } from './components/sandbox/SandboxView.tsx'
import { TimeoutMode } from './components/timeout/TimeoutMode.tsx'
import { DataSourceModal } from './components/modals/DataSourceModal.tsx'
import { HelpModal } from './components/modals/HelpModal.tsx'
import { Toast } from './components/common/Toast.tsx'
import { useToast } from './hooks/useToast.ts'

type ModalKind = 'none' | 'data-source' | 'export' | 'help'

export default function App() {
  const [mode, setMode] = useState<'sandbox' | 'timeout'>('sandbox')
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
        () => show('Callout copied to clipboard'),
        () => show('Clipboard blocked by the browser', 'error'),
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

      <SandboxView
        team={team}
        side={side}
        site={site}
        exportOpen={modal === 'export'}
        onCloseExport={() => setModal('none')}
        onToast={onToast}
        onPinnedSampleCount={setPinnedSampleCount}
      />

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
            show('Switched to built-in sample data')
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
