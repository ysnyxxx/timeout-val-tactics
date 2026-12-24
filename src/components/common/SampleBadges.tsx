/**
 * The "n=" chip. Shown next to EVERY percentage in the app - a coach must
 * always be able to see how many rounds a number rests on.
 */
export function SampleCountBadge({ n, of = 'rounds' }: { readonly n: number; readonly of?: string }) {
  return (
    <span className="reaction__n" title={`From ${n} ${of}`}>
      n={n}
    </span>
  )
}
