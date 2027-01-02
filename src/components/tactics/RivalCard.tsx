import { useState } from 'react'
import { Printer, Presentation, X } from 'lucide-react'

import type { ScoutFilter, ScoutTeam } from '../../data/scout.ts'
import { evidence, gunName, gunReport, isGun } from '../../data/scout.ts'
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
import { NextStepCard } from '../next/NextStepCard.tsx'
import { SniperPanel } from '../scout/SniperPanel.tsx'
import type { NextStep } from '../next/useNextStep.ts'
import { RosterPicker } from './RosterPicker.tsx'
import type { Rival, RivalChoice } from './useRival.ts'

const LISTED = 12
const HABITS = 3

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
  readonly next: NextStep
  /** Holding the button that shows the view without the smoke. */
  readonly compare: boolean
  readonly onCompare: (on: boolean) => void
  readonly onSwap: (from: string, to: string) => void
  readonly onCall: () => void
  readonly onPrint: () => void
}

/** Pick the enemy team or Cloud9, and the roster. Holds everything from the Scout screen. */
export function RivalCard({ rival, map, mapName, reach, onChoice, hovered, onHover, onWindow, onIdea, next, compare, onCompare, onSwap, onCall, onPrint }: RivalCardProps) {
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
  // Few rounds, or one patch, change how far to trust the habits. Then this stays above them.
  const loud = ['few', 'low', 'none'].includes(evidence(rounds)) || matches.startsWith('patch-')
  const record = team !== null && (
    <p className="tac-dim">
      {rounds} {rival.side === 'defense' ? 'defense' : 'attack'} rounds{winsKnown && `, won ${won}`}. Last seen {monthText(team.to)}. <FewRounds rounds={rounds} />
      {matches.startsWith('patch-') && ' Places are from all patches.'}
    </p>
  )
  return (
    <section className={`tac-rival${mine ? ' tac-mine' : ''}`} aria-label="Team to look at">
      <h3 className="tac-rival__title">{mine ? 'What others see in us' : 'Beat this team'}</h3>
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
          {loud && record}
          <section className="tac-habits" data-guide="habits">
            <h3 className="panel__title">{mine ? 'What others can read in us' : 'Click a habit for the next step'}</h3>
            {habits.length === 0 ? <p className="tac-dim">{rival.filtered ? 'No clear habit with this filter.' : 'No clear habit in these rounds.'}</p> : (
              <InsightList
                insights={habits} picked={rival.insight}
                onPick={(insight) => (insight === rival.insight ? rival.clearFilter() : rival.openInsight(insight))}
              >
                <NextStepCard next={next} compare={compare} onCompare={onCompare} onSwap={onSwap} onCall={onCall} />
                {rival.plan.length > 0 && next.plan === null && <div className="scout-plan"><IdeaList ideas={rival.plan} onOpen={onIdea} /></div>}
              </InsightList>
            )}
            {rival.found.length > HABITS && (
              <MoreButton open={allHabits} onClick={() => setAllHabits(!allHabits)}>
                {allHabits ? 'Show fewer' : `Show all ${rival.found.length}`}
              </MoreButton>
            )}
            {next.plans.length > 0 && (
              <div className="tac-habits__acts" data-guide="call">
                {/* An opened card has its own. */}
                {next.plan === null && <button onClick={onCall}><Presentation size={15} /> Show plan</button>}
                <button onClick={onPrint}><Printer size={15} /> Match plan</button>
              </div>
            )}
          </section>
          {rival.filtered && rival.insight === null && (
            <button className="tac-back" onClick={rival.clearFilter}><X size={13} /> Skills are filtered. Show all</button>
          )}
          <details className="tac-rival__more">
            <summary>More details</summary>
            <div>
              {!loud && record}
              {rival.plan.length > 0 && next.plan !== null && (
                <section>
                  <h3 className="panel__title">More ideas from pro matches</h3>
                  <IdeaList ideas={rival.plan} onOpen={onIdea} />
                </section>
              )}
              <RosterPicker rival={rival} mapName={mapName} others />
              <details>
                <summary>Filter by skill, gun, time, player or patch</summary>
                <SkillFilter slice={slice} filter={full} onFilter={change} />
                <TimeFilter filter={full} onFilter={change} />
                <PersonFilter data={data} slice={slice} filter={full} onFilter={change} />
                <MatchFilter data={data} matches={matches} onMatches={rival.setMatches} />
              </details>
              {isGun(filter.show) || <GoalPanel rival={rival} map={map} reach={reach} hovered={hovered} onHover={onHover} onWindow={onWindow} />}
              {isGun(filter.show) && (
                <details>
                  <summary>{gunName(filter.show)} in numbers</summary>
                  {next.file !== null && <SniperPanel scout={next.file} gun={filter.show} side={rival.side} mapId={map.id} />}
                  <GunPanel report={gunReport(data, slice, filter.show, full)} data={data} allRosters={rival.isOnce} />
                </details>
              )}
              <details>
                <summary>All {isGun(filter.show) ? 'gun' : 'skill'} spots, and when</summary>
                {rival.allSpots.length === 0 ? <p className="tac-dim">No place used in 2 or more rounds.</p>
                  : <SpotTable spots={rival.allSpots.slice(0, LISTED)} data={data} filter={full} hovered={hovered} onHover={onHover} />}
              </details>
            </div>
          </details>
        </>
      )}
    </section>
  )
}
