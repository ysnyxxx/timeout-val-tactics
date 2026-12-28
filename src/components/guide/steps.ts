import type { Workspace } from '../../types/tactics.ts'

export interface GuideStep {
  /** The screen it is about. Without one, the guide stays where it is. */
  readonly screen?: Workspace
  /** The `data-guide` name of the part it points at. Without one, the card is in the middle. */
  readonly at?: string
  readonly title: string
  readonly text: string
}

/** Short on purpose: the way from a map to a plan, and where the rest is. Hints explain the details. */
export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    title: 'Welcome to TIMEOUT',
    text: 'Find what the enemy always does, and get a plan to beat it. This takes 30 seconds.',
  },
  {
    screen: 'tactics', at: 'map',
    title: '1. Pick a map and a side',
    text: 'Start here. Your five agents are below. The plans use them.',
  },
  {
    screen: 'tactics', at: 'lists',
    title: '2. Open an enemy habit',
    text: 'Pick a team and click a habit. You get the next step: what to say, who does what, and a plan B.',
  },
  {
    screen: 'tactics', at: 'call',
    title: '3. Take it to the match',
    text: 'The 60-second call is for a timeout. The match plan is one page to print.',
  },
  {
    screen: 'sandbox', at: 'lost',
    title: 'After the match',
    text: 'Sandbox shows why Cloud9 lost, and lets you try ideas on any map. Click ? to see this guide again.',
  },
]
