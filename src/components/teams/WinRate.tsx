import { AlertTriangle } from 'lucide-react'
import { MIN_SAMPLE_MAPS, winPct } from '../../data/teams.ts'
import { fromText } from '../common/sampleText.ts'
import { LOW_SAMPLE_THRESHOLD } from '../../types/tactics.ts'

/** Says so when a win rate comes from too few maps. */
export function SampleTag({ played }: { readonly played: number }) {
  if (played >= LOW_SAMPLE_THRESHOLD) return null
    if (played < MIN_SAMPLE_MAPS) return <em className="pill pill--none">Insufficient data</em>
  return <em className="pill pill--low" role="img" aria-label="Low sample" title="Low sample"><AlertTriangle size={11} aria-hidden /></em>
}

/** Win rate with the maps behind it. Too few maps give no number. Put a `SampleTag` near it. */
export function WinRate({ played, won }: { readonly played: number; readonly won: number }) {
  return (
    <span className="rate">
      <b className="mono">{played < MIN_SAMPLE_MAPS ? '--' : `${winPct({ played, won })}%`}</b>
      <span className="tac-dim ">{fromText(played, 'maps')}</span>
    </span>
  )
}
