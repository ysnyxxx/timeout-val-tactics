import type { Death, Fighter, RoundStory } from '../../data/deaths.ts'
import { deathTime, nameOf } from '../../data/deaths.ts'
import { abilityName } from '../../data/tactics.ts'
import { weaponName } from '../../data/weapons.ts'
import { distance } from '../../engine/reach.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { hint } from '../common/hint.ts'
import { AbilityBadge } from '../tactics/AbilityIcon.tsx'
import { AgentDisc } from '../tactics/AgentPortrait.tsx'
import { gunImage } from '../tactics/agentArt.ts'

const colorOf = (who: Fighter) => (who.ours ? 'var(--tac-plan)' : 'var(--tac-enemy)')
/** Discs closer than this, in screen units, are moved apart. */
const APART = 42

interface Helper { readonly key: string; readonly by: Fighter; readonly at: Vec2; readonly with: string; readonly proven: boolean; readonly text: string }

/** Everyone else who had a part in it, once each, with the strongest proof first. */
function helpers(death: Death): readonly Helper[] {
  const all = [
    ...death.hurt.map((h) => ({ by: h.by, with: h.with, proven: true, text: `Hit for ${h.amount} with ${weaponName(h.with)} before the kill.` })),
    ...death.helped.flatMap((h) => (h.skills.length === 0 ? [] : [{
      by: h.by, with: h.skills.at(-1)!, proven: true, text: `Got the assist with ${h.skills.map(abilityName).join(' or ')}.`,
    }])),
    ...death.used.map((u) => ({ by: u.by, with: u.skill, proven: false, text: `Used ${abilityName(u.skill)} ${Math.max(1, Math.round(u.ago))} s before. It may not have hit.` })),
  ]
  return all
    // The killer already stands on the map.
    .filter((h, i) => h.by.at !== null && h.by.id !== death.killer?.id && all.findIndex((o) => o.by.id === h.by.id) === i)
    .map((h) => ({ ...h, key: `${h.by.id} ${h.with}`, at: h.by.at! }))
}

/** Keeps every point at least `gap` away from the ones before it. */
function apart(points: readonly Vec2[], gap: number): readonly Vec2[] {
  const out: Vec2[] = []
  for (const p of points) {
    let at = p
    for (let turn = 0; turn < 16 && out.some((o) => distance(o, at) < gap); turn += 1) {
      const angle = (turn * Math.PI) / 4
      const far = gap * (turn < 8 ? 1 : 1.6)
      at = { x: p.x + Math.cos(angle) * far, y: p.y + Math.sin(angle) * far }
    }
    out.push(at)
  }
  return out
}

/** The picked death: who stood where, the shot, and the skills around it. The round's other deaths are small. */
export function DeathLayer({ round, death, size, onDeath }: {
  readonly round: RoundStory
  readonly death: Death | null
  readonly size: number
  readonly onDeath: (id: string) => void
}) {
  const others = round.deaths.filter((d) => d.id !== death?.id && d.who.at !== null)
  return (
    <>
      {others.map((d) => (
        <g
          key={d.id} className="tac-node death-other" transform={`translate(${d.who.at!.x} ${d.who.at!.y}) scale(${size})`} onClick={() => onDeath(d.id)}
          data-hint={hint(`${nameOf(d.who)} died here`, `${deathTime(round, d.time)}. Click to see how.`)}
        >
          <g className="pop">
            <circle r="16" fill="transparent" />
            <circle r="8.5" fill="#0b0f18" stroke={colorOf(d.who)} strokeWidth="2" />
            <path d="M-3.4-3.4 3.4 3.4M3.4-3.4-3.4 3.4" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        </g>
      ))}
      {death !== null && death.who.at !== null && <Picked key={death.id} round={round} death={death} at={death.who.at} size={size} />}
    </>
  )
}

function Picked({ round, death, at, size }: { readonly round: RoundStory; readonly death: Death; readonly at: Vec2; readonly size: number }) {
  const { who, killer } = death
  const side = helpers(death)
  const [victim, shooter, ...rest] = apart([at, killer?.at ?? at, ...side.map((h) => h.at)], APART * size) as [Vec2, Vec2, ...Vec2[]]
  const hasShooter = killer !== null && killer.at !== null
  const middle = { x: (victim.x + shooter.x) / 2, y: (victim.y + shooter.y) / 2 }
  const long = distance(victim, shooter) > 120 * size
  const gun = death.with === null ? null : gunImage(death.with)
  const label = death.far === null ? '' : `${Math.round(death.far)} m`
  const ownSkill = [...death.hurt.filter((h) => h.by.id === killer?.id).map((h) => h.with), ...death.used.filter((u) => u.by.id === killer?.id).map((u) => u.skill)][0]
  return (
    <g className="death-picked">
      {side.map((h, i) => h.proven && (
        <line key={h.key} x1={rest[i]!.x} y1={rest[i]!.y} x2={victim.x} y2={victim.y} className="death-help" stroke={colorOf(h.by)} strokeWidth={2.5 * size} strokeDasharray={`${7 * size} ${5 * size}`} />
      ))}
      {hasShooter && (
        <>
          <line x1={shooter.x} y1={shooter.y} x2={victim.x} y2={victim.y} className="death-shot" pathLength={1} stroke="#0b0f18" strokeWidth={8 * size} strokeLinecap="round" />
          <line x1={shooter.x} y1={shooter.y} x2={victim.x} y2={victim.y} className="death-shot" pathLength={1} stroke={colorOf(killer)} strokeWidth={4 * size} strokeLinecap="round" />
        </>
      )}
      {side.map((h, i) => (
        <Person key={h.key} at={rest[i]!} size={size} who={h.by} r={14} skill={h.with} faded={!h.proven} hint={hint(nameOf(h.by), h.text)} />
      ))}
      {hasShooter && (
        <Person
          at={shooter} size={size} who={killer} r={19} skill={ownSkill}
          hint={hint(`${nameOf(killer)} shot from here`, killer.place, death.with !== null && `${weaponName(death.with)}${label && `, ${label}`}.${death.head ? ' Headshot.' : ''}`)}
        />
      )}
      <g transform={`translate(${victim.x} ${victim.y}) scale(${size})`} data-hint={hint(`${nameOf(who)} died here`, `${deathTime(round, death.time)} at ${who.place}.`)}>
        <g className="pop"><AgentDisc agent={who.agent} x={0} y={0} r={19} ring={colorOf(who)} thick /></g>
        <g className="pop death-cross">
          <path d="M-10-10 10 10M10-10-10 10" stroke="#0b0f18" strokeWidth="8" strokeLinecap="round" />
          <path d="M-10-10 10 10M10-10-10 10" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        </g>
      </g>
      {hasShooter && long && (gun !== null || label !== '') && (
        <g transform={`translate(${middle.x} ${middle.y}) scale(${size})`} className="death-gun death-label">
          <rect x="-34" y={gun === null ? -9 : -17} width="68" height={gun === null ? 18 : 34} rx="5" />
          {gun !== null && <image href={gun} x="-28" y="-14" width="56" height="17" />}
          <text y={gun === null ? 4 : 13} textAnchor="middle">{label}</text>
        </g>
      )}
    </g>
  )
}

function Person({ at, size, who, r, skill, faded = false, hint: text }: {
  readonly at: Vec2
  readonly size: number
  readonly who: Fighter
  readonly r: number
  readonly skill: string | undefined
  readonly faded?: boolean
  readonly hint: string
}) {
  const gun = skill === undefined ? null : gunImage(skill)
  return (
    <g transform={`translate(${at.x} ${at.y}) scale(${size})`} data-hint={text} opacity={faded ? 0.75 : 1}>
      <g className="pop">
        <AgentDisc agent={who.agent} x={0} y={0} r={r} ring={colorOf(who)} dashed={faded} />
        {skill !== undefined && gun === null && <AbilityBadge ability={skill} x={r * 0.8} y={-r * 0.8} color={colorOf(who)} />}
        {gun !== null && <g className="death-gun"><rect x="-19" y={r + 2} width="38" height="14" rx="3" /><image href={gun} x="-16" y={r + 4} width="32" height="10" /></g>}
      </g>
    </g>
  )
}
