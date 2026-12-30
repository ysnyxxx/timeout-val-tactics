import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Crosshair, Eye, Play, Presentation, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'

import totals from '../../data/proof.json'
import { isStrong } from '../../data/proof.ts'
import type { CounterPlan, Route, Swap } from '../../data/counter.ts'
import { planCall, planText, routeNames, whoIs } from '../../data/counter.ts'
import { pctText } from '../../data/scout.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { hint } from '../common/hint.ts'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { useGrow } from './useGrow.ts'
import type { NextStep } from './useNextStep.ts'

interface NextStepCardProps {
  readonly next: NextStep
  readonly compare: boolean
  readonly onCompare: (on: boolean) => void
  /** Changes one agent of the user's team. */
  readonly onSwap: (from: string, to: string) => void
  readonly onCall: () => void
}

/** What to do about the habit above it: one sentence, who does what, a plan B and what can go wrong. */
export function NextStepCard({ next, compare, onCompare, onSwap, onCall }: NextStepCardProps) {
  const { plan, swap, change, again } = next
  const card = useRef<HTMLElement | null>(null)
  const id = plan?.id
  // The habit goes to the top of the panel, so its answer is on screen.
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    card.current?.closest('li')?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
  }, [id])
  if (plan === null) return null
  const call = planCall(plan)
  return (
    <section className="next" aria-label="Next step" ref={card}>
      <h4 className="next__title">Next step</h4>
      <p className="next__say">{call.say}</p>
      <ol className="next__steps">{call.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      <Routes plan={plan} onRoute={(route) => { change(plan.id, { route }); again() }} />
      {plan.smoke !== null && plan.route === 'through' && (
        <Sight next={next} plan={plan} compare={compare} onCompare={onCompare} />
      )}
      {swap !== null && plan.route === 'through' && <SwapIdea swap={swap} onSwap={onSwap} />}
      <p className="next__note next__note--risk"><ShieldAlert size={15} aria-hidden /> <span><b>Watch out:</b> {call.danger}.</span></p>
      <Trust plan={plan} />
      <div className="next__acts">
        <button className="next__go" onClick={onCall}><Presentation size={15} /> Show plan</button>
        <CopyButton text={planText(plan)} />
      </div>
    </section>
  )
}

export function Routes({ plan, onRoute }: { readonly plan: CounterPlan; readonly onRoute: (route: Route) => void }) {
  const names = routeNames(plan)
  if (names === null) return null
  return (
    <div className="next__routes" role="group" aria-label="Our answer">
      {(['through', 'around'] as const).map((r, i) => (
        <button key={r} aria-pressed={plan.route === r} onClick={() => onRoute(r)}><em>Plan {i === 0 ? 'A' : 'B'}</em> {names[r]}</button>
      ))}
      {plan.route === 'around' && plan.side === 'defense' && plan.otherProof !== null && <p className="tac-dim">{plan.otherProof}.</p>}
    </div>
  )
}

/** How often such a habit was still there later, counted over whole teams. */
function Trust({ plan }: { readonly plan: CounterPlan }) {
  if (plan.kind !== 'skill') return null
  const strong = isStrong(plan)
  const row = strong ? totals.strong : totals.weak
  return (
    <p
      className="next__note"
      data-hint={hint(
        'Do habits last?',
        `We looked for habits in older patches only, then checked newer ones, for ${totals.teams} teams. ${row.repeated} of ${row.checked} like this one were still the player's favorite place.`,
        `Players on other teams like the same place best ${row.othersPct}% of the time.`,
        'Counted over whole teams, not one roster. It says how lasting a habit is, not how often the plan wins.',
      )}
    >
      <ShieldCheck size={15} aria-hidden />
      <span><b>{strong ? 'Strong habit' : 'Weaker habit'}:</b> {pctText(row.repeated, row.checked)} like this were still there in later matches{strong ? '' : '. Keep plan B ready'}.</span>
    </p>
  )
}

function SwapIdea({ swap, onSwap }: { readonly swap: Swap; readonly onSwap: NextStepCardProps['onSwap'] }) {
  return (
    <div className="next__swap">
      <AgentPortrait agent={swap.player.agent} size={34} />
      <span>
        <strong>Better with {agentName(swap.player.agent)}</strong>
        <span className="tac-dim">
          {whoIs(swap.player)} has {swap.player.rounds} rounds on {agentName(swap.player.agent)}. {abilityName(swap.ability)} from {swap.place} aims over this spot, and pros used it {swap.uses} times.
        </span>
        <button className="tac-back" onClick={() => onSwap(swap.from, swap.player.agent)}><RefreshCw size={12} /> Use {agentName(swap.player.agent)} instead of {agentName(swap.from)}</button>
      </span>
    </div>
  )
}

/** Degrees from one aim to another, between -180 and 180. */
const turnText = (angle: number) => Math.round((((angle * 180) / Math.PI) % 360 + 540) % 360 - 180)

function Sight({ next: { change, again, best, run }, plan, compare, onCompare }: {
  readonly next: NextStep
  readonly plan: CounterPlan
  readonly compare: boolean
  readonly onCompare: (on: boolean) => void
}) {
  const grown = useGrow(`${plan.id} ${run}`)
  const pct = Math.round(plan.smoke!.pct * grown)
  return (
    <div className="next__sight">
      <p><b className="mono">{pct}%</b> of the sniper&apos;s view blocked</p>
      <div className="next__bar" aria-hidden><i style={{ width: `${pct}%` }} /></div>
      <div className="tac-chips">
        <button onClick={again}><Play size={12} /> Drop smoke</button>
        <button
          aria-pressed={compare} onPointerDown={() => onCompare(true)} onPointerUp={() => onCompare(false)} onPointerLeave={() => onCompare(false)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onCompare(true)} onKeyUp={() => onCompare(false)}
        >
          <Eye size={12} /> Hold to compare
        </button>
        <button onClick={() => best(plan)}><Crosshair size={12} /> Best spot</button>
      </div>
      <label>
        <span>Turn the sniper</span>
        <input
          type="range" min={-180} max={180} step={5} value={turnText(plan.op!.aimAngle)}
          onChange={(e) => change(plan.id, { aim: (Number(e.target.value) * Math.PI) / 180 })}
        />
      </label>
      <p className="tac-dim">Drag the smoke on the map to try another spot. This is an estimate on a flat map, and the data has no aim for the gun, so turn it to what you see.</p>
    </div>
  )
}

export function CopyButton({ text, label = 'Copy' }: { readonly text: string; readonly label?: string }) {
  const [copied, setCopied] = useState<string | null>(null)
  const done = copied === text
  return (
    <button onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(text), () => setCopied(null))}>
      {done ? <Check size={14} /> : <Copy size={14} />} {done ? 'Copied' : label}
    </button>
  )
}
