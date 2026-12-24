import { Share2 } from 'lucide-react'
import { useState } from 'react'

import { sharePlan } from '../../data/cloud.ts'

type State = 'ready' | 'saving' | 'failed' | { readonly plan: string; readonly link: string; readonly copied: boolean }

/** Makes a link to the plan. A changed plan needs a new link. */
export function SharePlan({ plan }: { readonly plan: string }) {
  const [state, setState] = useState<State>('ready')
  const shared = typeof state === 'object' && state.plan === plan ? state : null

  const share = async () => {
    setState('saving')
    try {
      const link = await sharePlan(plan)
      const copied = await navigator.clipboard.writeText(link).then(() => true, () => false)
      setState({ plan, link, copied })
    } catch {
      setState('failed')
    }
  }

  return (
    <div className="tac-share">
      {shared === null ? (
        <button className="tac-back" disabled={state === 'saving'} onClick={share}>
          <Share2 size={13} /> {state === 'saving' ? 'Making a link' : 'Share this plan'}
        </button>
      ) : (
        <>
          <input readOnly aria-label="Link to this plan" value={shared.link} onFocus={(e) => e.target.select()} />
          <p className="tac-dim">{shared.copied ? 'Link copied.' : 'Copy this link.'} Anyone with it can see the plan for 90 days.</p>
        </>
      )}
      {state === 'failed' && <p className="tac-dim" role="alert">Couldn&apos;t make a link. Try again.</p>}
    </div>
  )
}
