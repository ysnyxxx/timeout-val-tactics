import { fromText } from './sampleText.ts'

/**
 * Shown next to EVERY percentage in the app - a coach must always be able to
 * see how many rounds, uses or maps a number rests on.
 */
export function SampleCountBadge({ n, of }: { readonly n: number; readonly of?: 'rounds' | 'uses' | 'maps' }) {
  return <span className="reaction__n">{fromText(n, of)}</span>
}
