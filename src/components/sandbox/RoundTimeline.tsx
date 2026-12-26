import { useEffect, useRef } from 'react'
import { ChevronRight } from 'lucide-react'

import type { RoundStory, SkillUse } from '../../data/deaths.ts'
import { endText, lengthText, usesIn } from '../../data/deaths.ts'
import { agentName, clock } from '../../data/tactics.ts'
import { weaponName } from '../../data/weapons.ts'
import { Fold } from '../common/Fold.tsx'
import { GameIcon } from '../common/GameIcons.tsx'
import { glide } from '../common/glide.ts'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { DeathList } from './DeathList.tsx'
import { WeaponIcon } from './WeaponIcon.tsx'

type Uses = RoundStory['skills']

const siteText = (site: string | null) => (site === null ? '' : site.toUpperCase())

/** Every round of the lost map. The open one shows the plant, the skills of both teams and every death. */
export function RoundTimeline({ rounds, round, deathId, follow, own, enemy, onRound, onDeath }: {
  readonly rounds: readonly RoundStory[]
  readonly round: RoundStory | null
  readonly deathId: string | null
  /** Scroll to what is open. Off until something is picked, so a new match starts at the top. */
  readonly follow: boolean
  readonly own: string
  readonly enemy: string
  readonly onRound: (number: number) => void
  readonly onDeath: (id: string) => void
}) {
  const all = (whose: keyof Uses) => rounds.reduce((sum, r) => sum + usesIn(r.skills[whose]), 0)
  const planted = rounds.filter((r) => r.planted !== null)
  const ours = planted.filter((r) => r.side === 'attack').length
  const usual = rounds.reduce((sum, r) => sum + r.length, 0) / rounds.length
  const attack = rounds.filter((r) => r.side === 'attack').length
  return (
    <>
      <section>
        <h3 className="panel__title">Whole match</h3>
        <table className="match-sum">
          <thead><tr><td /><th scope="col" data-ours>{own}</th><th scope="col">{enemy}</th></tr></thead>
          <tbody>
            <tr><th scope="row"><GameIcon name="smoke" size={14} /> Skills used</th><td>{all('ours')}</td><td>{all('theirs')}</td></tr>
            <tr><th scope="row"><GameIcon name="late" size={14} /> Skills per round</th><td>{Math.round(all('ours') / rounds.length)}</td><td>{Math.round(all('theirs') / rounds.length)}</td></tr>
            <tr><th scope="row"><GameIcon name="postplant" size={14} /> Plants on attack</th><td>{ours} of {attack} rounds</td><td>{planted.length - ours} of {rounds.length - attack} rounds</td></tr>
          </tbody>
        </table>
        <p className="tac-dim">A round took {lengthText(usual)} on average, from the barriers down to the end.</p>
      </section>
      <section>
        <h3 className="panel__title">Round by round</h3>
        <div className="round-head" aria-hidden><span>Round</span><span>Spike</span><span>Took</span><span>Skills used</span></div>
        <ol className="round-list">
          {rounds.map((r) => (
            <RoundRow key={r.number} round={r} open={r.number === round?.number} deathId={deathId} follow={follow} own={own} enemy={enemy} onRound={onRound} onDeath={onDeath} />
          ))}
        </ol>
        <p className="tac-dim">Skills are counted from the buy time on. The data leaves out a few ultimates, such as Jett's and Reyna's.</p>
      </section>
    </>
  )
}

function RoundRow({ round, open, deathId, follow, own, enemy, onRound, onDeath }: {
  readonly round: RoundStory
  readonly open: boolean
  readonly deathId: string | null
  readonly follow: boolean
  readonly own: string
  readonly enemy: string
  readonly onRound: (number: number) => void
  readonly onDeath: (id: string) => void
}) {
  const ref = useRef<HTMLLIElement>(null)
  const show = open && follow
  useEffect(() => {
    if (show) return glide(ref.current!, 'top')
  }, [show])
  const [mine, theirs] = [usesIn(round.skills.ours), usesIn(round.skills.theirs)]
  return (
    <li ref={ref} className="round-row" data-won={round.won}>
      <button aria-expanded={open} onClick={() => onRound(round.number)}>
        <span className="round-row__number"><b>{round.number}</b> <em>{round.won ? 'Won' : 'Lost'}</em> <GameIcon name={round.side} size={13} /></span>
        <span className="round-row__plant" data-on={round.planted !== null}>
          {round.planted === null ? 'No plant' : <><GameIcon name="postplant" size={13} /> {siteText(round.site)} {clock(round.planted)}</>}
        </span>
        <span>{lengthText(round.length)}</span>
        <span className="round-row__skills" aria-label={`${own} used ${mine} skills, ${enemy} used ${theirs}`}><b data-ours>{mine}</b><b>{theirs}</b></span>
        <ChevronRight size={14} aria-hidden />
      </button>
      <Fold open={open}>
        <div className="round-open">
          <p>
            <GameIcon name={round.side} size={14} /> We were on {round.side}. {endText(round)} after {lengthText(round.length)}.
          </p>
          <p>
            <GameIcon name="postplant" size={14} />{' '}
            {round.planted === null ? 'The spike was not planted.'
              : `${round.side === 'attack' ? 'We' : 'They'} planted ${round.site === null ? '' : `on ${siteText(round.site)} `}with ${clock(round.planted)} left. ${round.aliveAtPlant} of us ${round.aliveAtPlant === 1 ? 'was' : 'were'} alive.`}
          </p>
          <DeathList round={round} deathId={deathId} follow={follow} onDeath={onDeath} />
          <h4 className="panel__title">Skills used</h4>
          <SkillUses name={own} uses={round.skills.ours} ours />
          <SkillUses name={enemy} uses={round.skills.theirs} ours={false} />
        </div>
      </Fold>
    </li>
  )
}

/** One team's skills in a round, by agent. */
function SkillUses({ name, uses, ours }: { readonly name: string; readonly uses: readonly SkillUse[]; readonly ours: boolean }) {
  const agents = [...new Set(uses.map((u) => u.agent))]
  return (
    <div className="skill-uses" data-ours={ours}>
      <p><strong>{name}</strong> <b>{usesIn(uses)}</b></p>
      <ul>
        {agents.map((agent) => (
          <li key={agent}>
            <AgentPortrait agent={agent} size={24} />
            {uses.filter((u) => u.agent === agent).map((u) => (
              <span key={u.skill} title={`${agentName(agent)}: ${weaponName(u.skill)}, ${u.times} ${u.times === 1 ? 'time' : 'times'}`}>
                <WeaponIcon id={u.skill} height={14} />{u.times > 1 && <small>×{u.times}</small>}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
