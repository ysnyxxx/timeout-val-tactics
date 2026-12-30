import type { Workspace } from '../../types/tactics.ts'

export interface GuideStep {
  /** The screen it is about. Without one, the guide stays where it is. */
  readonly screen?: Workspace
  /** The `data-guide` name of the part it points at. Without one, the card is in the middle. */
  readonly at?: string
  /** The `data-guide` name of the bigger part around it, lit up while it is still loading. */
  readonly around?: string
  /** Opens a sample lost match on this tab. Only while the AI is turned on. */
  readonly lostTab?: 'coach' | 'chat'
  readonly title: string
  readonly text: string
}

/** Short on purpose: the way from a map to a plan, and where the rest is. Hints explain the details. */
const STEPS: readonly GuideStep[] = [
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
    text: 'Show plan puts one plan on the full screen for the team. The match plan is one page to print.',
  },
  {
    screen: 'sandbox', at: 'lost',
    title: 'After the match',
    text: 'Sandbox shows why Cloud9 lost, and lets you try ideas on any map. Click ? to see this guide again.',
  },
  {
    screen: 'sandbox', at: 'ai-scope', around: 'report', lostTab: 'coach',
    title: 'Choose what the AI looks at',
    text: 'Here is a real lost match. Pick one round to talk about, or pick Whole match.',
  },
  {
    screen: 'sandbox', at: 'ai-coach', around: 'report', lostTab: 'coach',
    title: 'Get advice from the AI coach',
    text: 'On the Coach tab, click this button. The coach tells you what went wrong and what to do next time.',
  },
  {
    screen: 'sandbox', at: 'ai-chat', around: 'report', lostTab: 'chat',
    title: 'Talk to the AI',
    text: 'On the Ask AI tab, ask anything about the match. Draw a tactic on the map and the AI sees it too. At the end, it can sum up your chat.',
  },
]

const WITHOUT_AI = STEPS.filter((step) => step.lostTab === undefined)

/** The steps to show. The AI has its own steps only where it is turned on. */
export const guideSteps = (ai: boolean): readonly GuideStep[] => (ai ? STEPS : WITHOUT_AI)
