import { useState } from 'react'
import { X } from 'lucide-react'

import type { ScoutFilter, ScoutTeam } from '../../data/scout.ts'
import { gunReport, isGun } from '../../data/scout.ts'
import type { MapTactics, Tactic } from '../../data/tactics.ts'
import { LEAGUES, monthText } from '../../data/teams.ts'
import { MatchFilter, PersonFilter, SkillFilter, TimeFilter } from '../scout/ScoutFilters.tsx'
import { GameIcon } from '../common/GameIcons.tsx'
import { MoreButton } from '../common/MoreButton.tsx'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { TeamSelect } from '../common/TeamSelect.tsx'
import { FewRounds, GunPanel, IdeaList, InsightList, SpotTable } from '../scout/ScoutReport.tsx'
import { GoalPanel } from '../scout/SkillGoals.tsx'
import type { ReachMap } from '../../engine/reach.ts'
import { RosterPicker } from './RosterPicker.tsx'
import type { Rival, RivalChoice } from './useRival.ts'

const LISTED = 12
const HABITS = 2

interface RivalCardProps {
  readonly rival: Rival
  readonly map: MapTactics
  readonly mapName: string
  readonly reach: ReachMap
  readonly onChoice: (change: Partial<RivalChoice>) => void
  readonly hovered: string | null
  readonly onHover: (key: string | null) => void
  /** Show another part of the round. */
  readonly onWindow: (window: number | null) => void
  /** Show a pro spot that answers a habit. */
  readonly onIdea: (tactic: Tactic) => void
}

/** Pick the enemy team or Cloud9, and the roster. Holds everything from the Scout screen. */
export function RivalCard({ rival, map, mapName, reach, onChoice, hovered, onHover, onWindow, onIdea }: RivalCardProps) {
  const { team, mine, ours, rivals, data, slice, filter, full, matches } = rival
  const [allHabits, setAllHabits] = useState(false)
  const change = (next: Partial<ScoutFilter>) => {
    if (next.window !== undefined && next.window !== full.window) onWindow(next.window)
    rival.setFilter(next)
  }
  // The opened habit stays in the short list.
  const habits = allHabits ? rival.found : rival.found.filter((h, i) => i < HABITS || h === rival.insight)
  const options = (teams: readonly ScoutTeam[]) => teams.map((t) => ({ value: t.id, name: t.name }))
  const [rounds = 0, won = 0] = slice?.rounds[rival.side] ?? []
  // Two maps: saying how many they won would tell how each match ended.
  const winsKnown = slice?.won !== null
  return (
    <section className={`tac-rival${mine ? ' tac-mine' : ''}`} aria-label="Team to look at">
      <h3 className="tac-rival__title">Where teams use their skills</h3>
      <p className="tac-dim">
        {mine ? 'See where Cloud9 uses each skill most. Click Enemy team to see the enemy.'
          : 'See where the enemy uses each skill most. Click Cloud9 setup to see our own.'}
      </p>
      <div className="tac-rival__who">
        <button aria-pressed={!mine} onClick={() => onChoice({ mine: false })}><GameIcon name="kill" size={17} /> Enemy team</button>
        <button
          aria-pressed={mine} disabled={ours.length === 0} onClick={() => onChoice({ mine: true })}
          title={ours.length === 0 ? `No Cloud9 data on ${mapName}` : 'What Cloud9 does itself'}
        >
          <TeamBadge name="Cloud9" size={20} /> Cloud9 setup
        </button>
      </div>
      {mine ? (
        <TeamSelect
          label="Cloud9 team" value={team!.id} groups={[{ name: 'Cloud9', teams: options(ours) }]}
          onChange={(id) => onChoice({ ownId: id! })}
        />
      ) : (
        <TeamSelect
          label="Enemy team" value={team?.id ?? null} anyLabel="All pro teams" onChange={(enemyId) => onChoice({ enemyId })}
          groups={LEAGUES.map((l) => ({ name: l.name, teams: options(rivals.filter((t) => t.league === l.id)) }))}
        />
      )}
      {rival.swapped && <p className="tac-dim">The team you picked has too few {mapName} maps, so this is {team!.name}.</p>}
      {team === null && <p className="tac-dim">Pick a team to see its rosters and where it uses skills.</p>}
      {rival.failed && <p className="tac-dim">This team didn't load. Pick another one.</p>}
      {team !== null && data === null && !rival.failed && <p className="tac-dim">Loading team</p>}
      {team !== null && data !== null && slice !== null && (
        <>
          <RosterPicker rival={rival} mapName={mapName} />
          <p className="tac-dim">
            {rounds} {rival.side === 'defense' ? 'defense' : 'attack'} rounds{winsKnown && `, won ${won}`}. Last seen {monthText(team.to)}. <FewRounds rounds={rounds} />
            {matches.startsWith('patch-') && ' Places are from all patches.'}
          </p>
          {rival.filtered && (
            <button className="tac-back" onClick={rival.clearFilter}><X size={13} /> Skills are filtered. Show all</button>
          )}
          <SkillFilter slice={slice} filter={full} onFilter={change} />
          {isGun(filter.show) || <GoalPanel rival={rival} map={map} reach={reach} hovered={hovered} onHover={onHover} onWindow={onWindow} />}
          {isGun(filter.show) && <GunPanel report={gunReport(data, slice, filter.show, full)} data={data} allRosters={rival.isOnce} />}
          <section>
            <h3 className="panel__title">{mine ? 'What others can read in us' : 'What stands out, and what to do'}</h3>
            {habits.length === 0 ? <p className="tac-dim">{rival.filtered ? 'No clear habit with this filter.' : 'No clear habit in these rounds.'}</p> : (
              <InsightList
                insights={habits} picked={rival.insight}
                onPick={rival.openInsight}
              >
                {rival.plan.length > 0 && <div className="scout-plan"><IdeaList ideas={rival.plan} onOpen={onIdea} /></div>}
              </InsightList>
            )}
            {rival.found.length > HABITS && (
              <MoreButton open={allHabits} onClick={() => setAllHabits(!allHabits)}>
                {allHabits ? 'Show fewer' : `Show all ${rival.found.length}`}
              </MoreButton>
            )}
          </section>
          <details>
            <summary>More filters: time, player, agent, patch</summary>
            <TimeFilter filter={full} onFilter={change} />
            <PersonFilter data={data} slice={slice} filter={full} onFilter={change} />
            <MatchFilter data={data} matches={matches} onMatches={rival.setMatches} />
          </details>
          <details>
            <summary>All {isGun(filter.show) ? 'gun' : 'skill'} spots, and when</summary>
            {rival.allSpots.length === 0 ? <p className="tac-dim">No place used in 2 or more rounds.</p>
              : <SpotTable spots={rival.allSpots.slice(0, LISTED)} data={data} filter={full} hovered={hovered} onHover={onHover} />}
          </details>
        </>
      )}
    </section>
  )
}
