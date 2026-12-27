import { GameIcon } from '../common/GameIcons.tsx'
import type { RoundStory } from '../../data/deaths.ts'
import { endText } from '../../data/deaths.ts'
import type { Loss } from '../../data/losses.ts'

/** What the coach and the chat look at: the open round, or the whole match. */
export function AiScope({ loss, round, whole, onWhole, onPickRound }: {
  readonly loss: Loss
  /** The open round. */
  readonly round: RoundStory | null
  readonly whole: boolean
  readonly onWhole: (whole: boolean) => void
  /** Goes to the list of rounds. */
  readonly onPickRound: () => void
}) {
  const one = whole ? null : round
  return (
    <section className="ai-scope" data-guide="ai-scope">
      <div className="segmented" role="group" aria-label="What the AI looks at">
        <button aria-pressed={one !== null} onClick={() => (round === null ? onPickRound() : onWhole(false))}>{round === null ? 'Pick a round' : `Round ${round.number}`}</button>
        <button aria-pressed={one === null} onClick={() => onWhole(true)}>Whole match</button>
      </div>
      {one === null ? <p>The AI looks at all {loss.rounds.length} rounds of this match.</p> : (
        <p>
          <GameIcon name={one.side} size={15} /> The AI looks at <strong>round {one.number}</strong>, {one.side === 'attack' ? 'attack' : 'defense'}, {one.won ? 'won' : 'lost'}. {endText(one)}.
          <span className="tac-dim"> Click a number at the top to change the round.</span>
        </p>
      )}
    </section>
  )
}
