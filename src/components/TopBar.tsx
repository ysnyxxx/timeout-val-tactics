import { CircleHelp, Crosshair, Database, Share2, Timer } from 'lucide-react'

import type { Side, SiteFilter } from '../types/tactics.ts'
import type { SampleTeam } from '../types/tactics.ts'
import { MAP_LABEL } from '../data/sampleData.ts'

interface TopBarProps {
  readonly teams: readonly SampleTeam[]
  readonly teamId: string
  readonly onTeamChange: (id: string) => void
  readonly side: Side
  readonly onSideChange: (side: Side) => void
  readonly site: SiteFilter
  readonly onSiteChange: (site: SiteFilter) => void
  readonly dataSourceLabel: string
  readonly onOpenDataSource: () => void
  readonly onOpenHelp: () => void
  readonly onOpenExport: () => void
  readonly onCallTimeout: () => void
}

const SIDES: readonly { id: Side; label: string }[] = [
  { id: 'attack', label: 'Attack' },
  { id: 'defense', label: 'Defense' },
]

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
        title="Reset view to the full map (placed utility is kept)"
      >
        <span className="topbar__logo-mark">
          <Crosshair size={17} />
        </span>
        TIMEOUT
      </button>

      <span className="badge badge--map" title="Original schematic geometry - no Riot map art">
        {MAP_LABEL} · Active
      </span>

      <label className="row" style={{ gap: 5 }}>
        <span className="visually-hidden">Opponent team</span>
        <select
          value={props.teamId}
          onChange={(event) => props.onTeamChange(event.target.value)}
          aria-label="Opponent team"
        >
          {props.teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      </label>

      <div className="segmented" role="group" aria-label="Side">
        {SIDES.map((s) => (
          <button
            key={s.id}
            aria-pressed={props.side === s.id}
            onClick={() => props.onSideChange(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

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

      <span className="topbar__spacer" />

      <button className="badge" onClick={props.onOpenDataSource} title="Change data source">
        <Database size={13} /> {props.dataSourceLabel}
      </button>

      <button onClick={props.onOpenHelp} aria-label="Help and keyboard shortcuts" title="Help (?)">
        <CircleHelp size={15} />
      </button>

      <button onClick={props.onOpenExport} title="Export tactical PNG or text brief">
        <Share2 size={14} /> Export
      </button>

      <button className="cta-timeout" onClick={props.onCallTimeout}>
        <Timer size={16} /> CALL TIMEOUT [60s]
      </button>
    </header>
  )
}
