import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ShieldAlert, X } from 'lucide-react'

import { planCall, planText, planTitle, shortHabit } from '../../data/counter.ts'
import type { MapTactics } from '../../data/tactics.ts'
import type { Side } from '../../types/tactics.ts'
import { SideSwitch } from '../common/SideSwitch.tsx'
import { CopyButton, Routes } from './NextStepCard.tsx'
import { PlanPicture } from './PlanPicture.tsx'
import type { NextStep } from './useNextStep.ts'

interface CallScreenProps {
  readonly next: NextStep
  readonly map: MapTactics
  readonly teamName: string
  readonly side: Side
  readonly onSide: (side: Side) => void
  readonly onClose: () => void
}

/** The Next step on a full screen, to show the team: pick a habit, read the plan. */
export function CallScreen({ next, map, teamName, side, onSide, onClose }: CallScreenProps) {
  const [pickedId, setPickedId] = useState<string | null>(next.plan?.id ?? null)
  const close = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    close.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  // The plan that was open comes along, also when it is not one of the clearest.
  const list = next.plan === null || next.plans.some((p) => p.id === next.plan!.id) ? next.plans : [next.plan, ...next.plans]
  const plan = list.find((p) => p.id === pickedId) ?? list[0] ?? null
  const call = plan === null ? null : planCall(plan)
  return createPortal(
    <div className="call" role="dialog" aria-modal="true" aria-label="Show plan">
      <header className="call__top">
        <span className="call__who">{planTitle({ teamName, mapId: map.id })}</span>
        <button ref={close} className="call__close" onClick={onClose}><X size={15} /> Close</button>
      </header>
      <div className="call__body">
        <aside className="call__pick">
          <SideSwitch title="We play" side={side} onSide={(s) => { onSide(s); setPickedId(null) }} />
          <h3 className="panel__title">Their habits</h3>
          {list.map((p) => (
            <button key={p.id} aria-pressed={p.id === plan?.id} onClick={() => setPickedId(p.id)}>
              <strong>{shortHabit(p)}</strong>
              <span className="tac-dim">{p.rounds} of {p.of} {p.kind === 'site' ? 'plants' : 'rounds'}</span>
            </button>
          ))}
        </aside>
        {plan === null || call === null ? <p className="call__none">No clear habit on this side in our data.</p> : (
          <>
            <main className="call__say">
              <p className="call__line">{call.say}</p>
              <ol>{call.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              <p className="next__note next__note--risk"><ShieldAlert size={17} aria-hidden /> <span><b>Watch out:</b> {call.danger}.</span></p>
              <Routes plan={plan} onRoute={(route) => next.change(plan.id, { route })} />
              <CopyButton text={planText(plan)} />
            </main>
            <PlanPicture plan={plan} map={map} id="call" zoom={1.8} />
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
