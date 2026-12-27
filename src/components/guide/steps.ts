import type { Workspace } from '../../types/tactics.ts'

export interface GuideStep {
  /** The screen it is about. Without one, the guide stays where it is. */
  readonly screen?: Workspace
  /** The `data-guide` name of the part it points at. Without one, the card is in the middle. */
  readonly at?: string
  readonly title: string
  readonly text: string
}

export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    title: 'Welcome to TIMEOUT',
    text: 'See how pro teams play each map, then plan your own round. This short guide shows you where everything is.',
  },
  {
    screen: 'tactics', at: 'map',
    title: 'Pick a map and a side',
    text: 'Start here. Choose the map, then choose if your team attacks or defends.',
  },
  {
    screen: 'tactics', at: 'team',
    title: 'Build your team',
    text: 'These are your five agents. Click an agent or one of their skills, then click the map to put it there.',
  },
  {
    screen: 'tactics', at: 'spots',
    title: 'See what the pros do',
    text: 'Each face on the map is a spot where pros use a skill. Red ones are the enemy team. Click a face to learn more.',
  },
  {
    screen: 'tactics', at: 'round',
    title: 'Follow the round',
    text: 'Each color is one part of the round. Click one to see only what happens then.',
  },
  {
    screen: 'tactics', at: 'lists',
    title: 'Study the enemy',
    text: 'Pick an enemy team here to see where they stand, which skills they use, and how to beat them.',
  },
  {
    screen: 'tactics', at: 'show',
    title: 'Too much on the map?',
    text: 'Open Show to turn things on or off, like the pro spots, the enemies and the heatmap.',
  },
  {
    screen: 'tactics', at: 'draw',
    title: 'Draw your plan',
    text: 'Open Draw to add arrows, lines and enemy skills. Press Ctrl+Z to undo.',
  },
  {
    screen: 'sandbox', at: 'agents',
    title: 'Sandbox is your playground',
    text: 'Try any idea on any map. Put your team and the enemy anywhere, then add their skills.',
  },
  {
    screen: 'sandbox', at: 'lost',
    title: 'Learn from lost matches',
    text: 'Turn this on to see how each player died, why Cloud9 lost, and what to change.',
  },
  {
    screen: 'teams', at: 'teams',
    title: 'Look up any team',
    text: 'Find a pro team and click it to see its players, its maps and how often it wins.',
  },
  {
    at: 'replay',
    title: 'That’s it!',
    text: 'Click this ? button any time to play the guide again.',
  },
]
