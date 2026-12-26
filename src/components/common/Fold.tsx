import type { ReactNode } from 'react'

import { useLeaving } from './useLeaving.ts'

interface Props { readonly open: boolean; readonly children: ReactNode }

/** Opens and closes by growing and shrinking, so what is below moves along. */
export function Fold({ open, children }: Props) {
  const { shown, leaving } = useLeaving(open, children)
  return shown !== null && <div className="fold" data-leaving={leaving} inert={leaving}><div>{shown}</div></div>
}

/** The same for a layer on the map, which only fades. */
export function Fade({ open, children }: Props) {
  const { shown, leaving } = useLeaving(open, children)
  return shown !== null && <g className="fade" data-leaving={leaving}>{shown}</g>
}
