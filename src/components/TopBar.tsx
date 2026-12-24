import { CircleHelp, Crosshair, Database, Radar, Map as MapIcon, Share2, Timer, Trophy } from 'lucide-react'

import type { SiteFilter, Workspace } from '../types/tactics.ts'
import type { SampleTeam } from '../types/tactics.ts'
import { MAP_LABEL } from '../data/sampleData.ts'
import { GameIcon } from './common/GameIcons.tsx'

interface TopBarProps {
  readonly workspace: Workspace
  readonly onWorkspaceChange: (workspace: Workspace) => void
  /** The Operator smoke board is open, which needs its own choices up here. */
  readonly practice: boolean
  readonly onPractice: (open: boolean) => void
  readonly teams: readonly SampleTeam[]
  readonly teamId: string
  readonly onTeamChange: (id: string) => void
  readonly site: SiteFilter
  readonly onSiteChange: (site: SiteFilter) => void
  readonly dataSourceLabel: string
  readonly onOpenDataSource: () => void
  readonly onOpenHelp: () => void
  readonly onOpenExport: () => void
  readonly onCallTimeout: () => void
}

const SITES: readonly { id: SiteFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'a', label: 'A' },
  { id: 'mid', label: 'Mid' },
  { id: 'b', label: 'B' },
]

export function TopBar(props: TopBarProps) {
  return (
    <header className="topbar">
      <button
        className="topbar__logo"
        onClick={() => props.onSiteChange('all')}
        title="Show the full map"
      >
        <span className="topbar__logo-mark">
          <Crosshair size={17} />
        </span>
        TIMEOUT
      </button>

      {props.practice && (
        <span className="badge badge--map" title="Map drawing adapted from Icarus (Apache-2.0)">
          <MapIcon size={13} /> {MAP_LABEL}
        </span>
      )}

      <div className="segmented" role="group" aria-label="Workspace">
        <button aria-pressed={props.workspace === 'scout'} onClick={() => props.onWorkspaceChange('scout')}>
          <Radar size={15} /> Scout
        </button>
        <button aria-pressed={props.workspace === 'sandbox'} onClick={() => props.onWorkspaceChange('sandbox')}>
          <MapIcon size={15} /> Sandbox
        </button>
        <button aria-pressed={props.workspace === 'tactics'} onClick={() => props.onWorkspaceChange('tactics')}>
          <GameIcon name="combo" size={15} /> Agent tactics
        </button>
        <button aria-pressed={props.workspace === 'teams'} onClick={() => props.onWorkspaceChange('teams')}>
          <Trophy size={15} /> Teams
        </button>
      </div>

      {/* Tactics come from many teams on many maps, so these choices don't apply there. */}
      {props.workspace === 'sandbox' && (
        <div className="segmented" role="group" aria-label="Sandbox">
          <button aria-pressed={!props.practice} onClick={() => props.onPractice(false)}>Lost matches</button>
          <button aria-pressed={props.practice} onClick={() => props.onPractice(true)}>Smoke practice</button>
        </div>
      )}

      {props.practice && (
        <label className="row" style={{ gap: 5 }}>
          <span className="visually-hidden">Enemy team</span>
          <select
            value={props.teamId}
            onChange={(event) => props.onTeamChange(event.target.value)}
            aria-label="Enemy team"
          >
            {props.teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name.split(' - ')[0]}
              </option>
            ))}
          </select>
        </label>
      )}

      {props.practice && (
        <div className="segmented" role="group" aria-label="Site filter">
          {SITES.map((s) => (
            <button
              key={s.id}
              aria-pressed={props.site === s.id}
              onClick={() => props.onSiteChange(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      <span className="topbar__spacer" />

      {props.practice && (
        <button className="badge" onClick={props.onOpenDataSource} title="Change data">
          <Database size={13} /> <span className="topbar__data">{props.dataSourceLabel}</span>
        </button>
      )}

      <button onClick={props.onOpenHelp} aria-label="Help" title="Help (?)">
        <CircleHelp size={15} />
      </button>

      {props.practice && (
        <button onClick={props.onOpenExport} title="Save as image or text">
          <Share2 size={14} /> Export
        </button>
      )}

      <button className="cta-timeout" onClick={props.onCallTimeout}>
        <Timer size={16} /> CALL TIMEOUT [60s]
      </button>
    </header>
  )
}
