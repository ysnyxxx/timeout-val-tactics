import { useEffect, useRef } from 'react'

import type { Death, Point, PointKind, RoundStory } from '../../data/deaths.ts'
import { deathTime, endText, nameOf, pointsOf } from '../../data/deaths.ts'
import { agentName } from '../../data/tactics.ts'
import { isGun } from '../../data/weapons.ts'
import { Fold } from '../common/Fold.tsx'
import { GameIcon } from '../common/GameIcons.tsx'
import { glide } from '../common/glide.ts'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { WeaponIcon } from './WeaponIcon.tsx'

const ICONS: Readonly<Record<PointKind, Parameters<typeof GameIcon>[0]['name']>> = {
  shot: 'kill', hurt: 'fire', helped: 'flash', used: 'late', numbers: 'combo', reply: 'attack', trade: 'cross',
}

/** The deaths of one round: every line is one death, and the open one says why. */
export function DeathList({ round, deathId, follow, onDeath }: {
  readonly round: RoundStory
  readonly deathId: string | null
  /** Scroll to the open death. */
  readonly follow: boolean
  readonly onDeath: (id: string) => void
}) {
  const plantAt = round.planted === null ? -1 : round.deaths.findIndex((d) => d.time > round.planted!)
  const plant = round.planted !== null && (
    <li className="death-event" key="plant"><time>{deathTime(round, round.planted)}</time><GameIcon name="postplant" size={14} /> Spike planted</li>
  )
  return (
    <ol className="death-list">
      {round.deaths.map((d, i) => [
        i === plantAt && plant,
        <DeathRow key={d.id} round={round} death={d} open={d.id === deathId} follow={follow} onDeath={onDeath} />,
      ])}
      {plantAt === -1 && plant}
      <li className="death-event"><time>{deathTime(round, round.length)}</time><GameIcon name="late" size={14} /> {endText(round)}</li>
    </ol>
  )
}

function DeathRow({ round, death, open, follow, onDeath }: {
  readonly round: RoundStory
  readonly death: Death
  readonly open: boolean
  readonly follow: boolean
  readonly onDeath: (id: string) => void
}) {
  const { who, killer } = death
  const ref = useRef<HTMLLIElement>(null)
  const show = open && follow
  useEffect(() => {
    // The death may be picked on the map or on the line above it.
    if (show) return glide(ref.current!, 'near')
  }, [show])
  // Only skills here. Guns that hit before are named when the line is open.
  const skills = [...new Set([...death.hurt.map((h) => h.with), ...death.helped.flatMap((h) => h.skills)])].filter((id) => !isGun(id)).slice(0, 3)
  return (
    <li ref={ref} className="death-row" data-ours={who.ours}>
      <button
        aria-expanded={open} onClick={() => onDeath(death.id)}
        aria-label={`${deathTime(round, death.time)}, ${who.ours ? 'our' : 'enemy'} ${nameOf(who)} died${killer === null ? '' : `, killed by ${nameOf(killer)}`}`}
      >
        <time>{deathTime(round, death.time)}</time>
        <span className="death-kill">
          {killer !== null && <span className="death-face" data-ours={killer.ours}><AgentPortrait agent={killer.agent} size={28} /></span>}
          {death.with !== null && <WeaponIcon id={death.with} height={15} />}
          <span className="death-face death-face--dead" data-ours={who.ours}><AgentPortrait agent={who.agent} size={28} /></span>
        </span>
        <span className="death-text">
          <strong>{agentName(who.agent)} died</strong>
          <span className="tac-dim">{who.place}</span>
        </span>
        <span className="death-skills" aria-hidden>{skills.map((id) => <WeaponIcon key={id} id={id} height={14} />)}</span>
      </button>
      <Fold open={open}>
        <ul className="death-why">
          {pointsOf(death).map((point, i) => <PointRow key={i} point={point} />)}
        </ul>
      </Fold>
    </li>
  )
}

function PointRow({ point }: { readonly point: Point }) {
  return (
    <li data-kind={point.kind}>
      {point.by === null ? <span className="death-why__icon"><GameIcon name={ICONS[point.kind]} size={15} /></span>
        : <span className="death-face" data-ours={point.by.ours}><AgentPortrait agent={point.by.agent} size={22} /></span>}
      <span>{point.text}</span>
      {point.skills.map((id) => <WeaponIcon key={id} id={id} height={14} />)}
    </li>
  )
}
