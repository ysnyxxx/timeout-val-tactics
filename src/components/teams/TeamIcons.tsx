import type { ReactNode } from 'react'
import { CalendarClock, Repeat, Trophy } from 'lucide-react'

import { GameIcon } from '../common/GameIcons.tsx'
import { TeamBadge } from '../common/TeamBadge.tsx'

const TROPHY = <Trophy size={13} aria-hidden />
const MOST = <Repeat size={13} aria-hidden />

/** For the buttons that put teams or rosters in order. */
// eslint-disable-next-line react-refresh/only-export-components -- plain icons, not a component
export const SORT_ICONS: Readonly<Record<'rate' | 'recent' | 'maps' | 'used', ReactNode>> = {
  rate: TROPHY, recent: <CalendarClock size={13} aria-hidden />, maps: MOST, used: MOST,
}

/** For the buttons All, Cloud9 and Other teams. */
export function TeamTagIcon({ tag }: { readonly tag: 'all' | 'cloud9' | 'other' }) {
  return tag === 'cloud9' ? <TeamBadge name="Cloud9" size={16} /> : <GameIcon name={tag === 'all' ? 'all' : 'combo'} size={13} />
}
