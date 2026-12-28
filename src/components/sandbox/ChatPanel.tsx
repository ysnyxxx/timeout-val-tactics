import type { FormEvent, KeyboardEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, Check, Copy, Equal, ListChecks, Pencil, Send, Sparkles } from 'lucide-react'

import type { ChatAnswer, ChatAsk, ChatSummary, Found, Rate, Turn } from '../../coach/chat.ts'
import { checkText, QUESTION_MAX, share, TURNS_SENT, TURNS_SUMMED, verdict } from '../../coach/chat.ts'
import type { Drawing } from '../../coach/drawing.ts'
import type { CoachAsk } from '../../coach/facts.ts'
import { isBad } from '../../coach/facts.ts'
import { PLACES } from '../../coach/places.ts'
import type { Coaching } from '../../data/coach.ts'
import { askChat } from '../../data/coach.ts'
import type { RoundStory } from '../../data/deaths.ts'
import type { Loss } from '../../data/losses.ts'
import { OWN_TEAMS } from '../../data/losses.ts'
import { roundFacts, roundIn } from '../../data/roundFacts.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { LOW_SAMPLE_THRESHOLD } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { SampleCountBadge } from '../common/SampleBadges.tsx'
import { glide } from '../common/glide.ts'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { drawingText } from './drawingOf.ts'
import { makeKept } from './kept.ts'

/** What was sent, and what came back. A message without a question asks for a summary. */
interface Message { readonly ask: ChatAsk; readonly reply: ChatAnswer | ChatSummary | 'waiting' | 'busy' | 'failed' }
/** One chat for each match. */
const chats = makeKept<readonly Message[]>([])
/** What is being typed. Picking something on the map closes the panel for a moment. */
const drafts = makeKept('')

const isAnswer = (reply: Message['reply']): reply is ChatAnswer => typeof reply === 'object' && 'answer' in reply
const pct = (rate: Rate) => `${Math.round(100 * share(rate))}%`

/** The chat as the AI gets it again. Summaries are left out, since they add nothing. */
const turnsOf = (messages: readonly Message[], most: number): readonly Turn[] => messages.flatMap(({ ask, reply }) =>
  (isAnswer(reply) && ask.question !== null ? [{ question: ask.question, answer: reply.answer, checks: reply.found.map((f) => f.check), round: ask.round?.number ?? null }] : [])).slice(-most)

/** First messages for this match, so nobody starts with an empty box. */
function starters(loss: Loss, coaching: Coaching, round: RoundStory | null, drawing: Drawing | null): readonly string[] {
  const flash = ['kay/o', 'breach', 'skye', 'sova', 'fade'].find((a) => loss.agents.includes(a)) ?? loss.agents[0]!
  const weak = coaching.fix.find((a) => isBad(a.fact))
  return [
    ...(drawing === null ? [] : ['What do you think of the tactic I drew?']),
    ...(round !== null ? [`Why did we ${round.won ? 'win' : 'lose'} round ${round.number}?`, 'What should we do next time in this situation?'] : [
      ...(weak === undefined ? [] : [`How do we fix this: ${weak.title.toLowerCase()}?`]),
      PLACES[loss.map]!.includes('C Site') ? 'Is 2 on A, 1 on B and 2 on C a good defense?' : 'Is 3 on A and 2 on B a good defense?',
    ]),
    `What if ${agentName(flash)} goes A and 4 go B on attack?`,
  ].slice(0, 3)
}

export function ChatPanel({ loss, coaching, match, round, drawing }: {
  readonly loss: Loss
  readonly coaching: Coaching
  readonly match: CoachAsk
  /** The round to talk about, or null for the whole match. */
  readonly round: RoundStory | null
  /** What is on the map, or null when it is empty. */
  readonly drawing: Drawing | null
}) {
  const messages = chats.use(loss.id)
  const text = drafts.use(loss.id)
  const [showDrawing, setShowDrawing] = useState(true)
  const last = useRef<HTMLLIElement>(null)
  const panel = useRef<HTMLElement>(null)
  const waiting = messages.at(-1)?.reply === 'waiting'
  const seen = showDrawing ? drawing : null
  useEffect(() => glide(last.current ?? panel.current!, 'top'), [messages])

  const send = (ask: ChatAsk, earlier: readonly Message[]) => {
    const show = (reply: Message['reply']) => chats.set(loss.id, [...earlier, { ask, reply }])
    show('waiting')
    askChat(ask).then(show, (error: Error) => show(error.message === 'busy' ? 'busy' : 'failed'))
  }
  const say = (question: string | null) => {
    // Someone can ask about round 3 while another one is open.
    const about = (question === null ? null : roundIn(question, loss.rounds)) ?? round
    send({ match, question, before: turnsOf(messages, question === null ? TURNS_SUMMED : TURNS_SENT), round: about === null ? null : roundFacts(about), drawing: seen }, messages)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim() === '' || waiting) return
    say(text.trim())
    drafts.set(loss.id, '')
  }
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter also picks a word while typing Chinese or Japanese.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    submit(event)
  }
  const said = turnsOf(messages, 1).length > 0
  return (
    <section className="chat" ref={panel} data-guide="ai-chat">
      <h3 className="panel__title"><Sparkles size={14} aria-hidden /> Talk to the AI coach</h3>
      {messages.length === 0 && (
        <>
          <p className="tac-dim">Say what you think went wrong, or try an idea. You can also draw a tactic on the map and explain it here. The AI sees both.</p>
          <div className="chat-starters">{starters(loss, coaching, round, seen).map((q) => <button key={q} onClick={() => say(q)}>{q}</button>)}</div>
        </>
      )}
      <ol className="chat-list" aria-live="polite">
        {messages.map(({ ask, reply }, i) => (
          <li key={i} ref={i === messages.length - 1 ? last : undefined}>
            {ask.question !== null && (
              <div className="chat-question rise">
                <p>{ask.question}</p>
                <small>{ask.round === null ? 'Whole match' : `Round ${ask.round.number}`}{ask.drawing !== null && <><Pencil size={11} aria-hidden /> with your drawing</>}</small>
              </div>
            )}
            {reply === 'waiting' ? <p className="chat-waiting">{ask.question === null ? 'Summing up the chat' : 'Thinking'}</p>
              : reply === 'busy' ? <p className="tac-dim">Too many messages for now. Try again in an hour.</p>
              : reply === 'failed' ? (
                <p className="tac-dim">
                  The AI did not answer. {i === messages.length - 1 && <button onClick={() => send(ask, messages.slice(0, -1))}>Try again</button>}
                </p>
              ) : isAnswer(reply) ? <Reply reply={reply} own={OWN_TEAMS.find((t) => t.id === loss.team)!.name} /> : <Summary summary={reply} />}
          </li>
        ))}
      </ol>
      {said && !waiting && (
        <button className="chat-sum" data-guide="ai-summary" onClick={() => say(null)}><ListChecks size={15} aria-hidden /> Sum up this chat</button>
      )}
      <form className="chat-form" onSubmit={submit}>
        {drawing !== null && (
          <label className="chat-drawing"><input type="checkbox" checked={showDrawing} onChange={(e) => setShowDrawing(e.target.checked)} /> <Pencil size={13} aria-hidden /> Show my drawing to the AI: {drawingText(drawing)}</label>
        )}
        <textarea value={text} rows={2} maxLength={QUESTION_MAX} onChange={(e) => drafts.set(loss.id, e.target.value)} onKeyDown={onKey} placeholder={seen === null ? 'Write a message' : 'Explain your tactic'} aria-label="Your message" />
        <button type="submit" disabled={waiting || text.trim() === ''} aria-label="Send"><Send size={16} aria-hidden /></button>
      </form>
      <p className="tac-source">
        The text is written by AI, so check it with your coach. Win rates are from past pro rounds in the hackathon's GRID data, VCT and Game Changers together. They don't tell how your next match ends.
        Where players stand is counted 20 seconds into the round on attack and 10 on defense.
      </p>
    </section>
  )
}

function Reply({ reply, own }: { readonly reply: ChatAnswer; readonly own: string }) {
  return (
    <div className="chat-answer rise">
      <p>{reply.answer}</p>
      {reply.found.length > 0 && <ul className="chat-found">{reply.found.map((f) => <FoundCard key={JSON.stringify(f.check)} found={f} own={own} />)}</ul>}
    </div>
  )
}

function Summary({ summary: { summary, plan, open } }: { readonly summary: ChatSummary }) {
  const [copied, setCopied] = useState<boolean | null>(null)
  const list = (title: string, lines: readonly string[]) => (lines.length === 0 ? [] : ['', title, ...lines.map((line) => `- ${line}`)])
  const copy = () => navigator.clipboard.writeText([summary, ...list('Do this', plan), ...list('Still open', open)].join('\n').trim()).then(() => setCopied(true), () => setCopied(false))
  return (
    <div className="chat-summary rise">
      <h4><ListChecks size={15} aria-hidden /> Summary of this chat</h4>
      {summary !== '' && <p>{summary}</p>}
      {plan.length > 0 && <><h5>Do this</h5><ol>{plan.map((line) => <li key={line}>{line}</li>)}</ol></>}
      {open.length > 0 && <><h5>Still open</h5><ul>{open.map((line) => <li key={line}>{line}</li>)}</ul></>}
      <button onClick={copy}>{copied === true ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied === null ? 'Copy' : copied ? 'Copied' : 'Copying is blocked here'}</button>
    </div>
  )
}

const VERDICTS = {
  better: { icon: ArrowUp, text: 'Better than usual' },
  worse: { icon: ArrowDown, text: 'Worse than usual' },
  same: { icon: Equal, text: 'About the same as usual' },
}

/** One number of the answer, straight from the totals and not from the AI. */
function FoundCard({ found, own }: { readonly found: Found; readonly own: string }) {
  const { check, pros, usual } = found
  const agents = check.kind === 'pick' ? check.agents : check.agent === null ? [] : [check.agent]
  const of = check.kind === 'pick' ? 'maps' : 'rounds'
  const result = verdict(found)
  const { icon: Icon, text } = VERDICTS[result ?? 'same']
  return (
    <li>
      <p className="chat-found__name">
        {check.kind !== 'pick' && <GameIcon name={check.side} size={15} />}
        {agents.map((a) => <AgentPortrait key={a} agent={a} size={24} />)}
        <strong>{checkText(check, agentName, abilityName)}</strong>
      </p>
      {pros === null ? <p className="tac-dim">Insufficient data. Fewer than 8 pro {of} match.</p> : (
        <>
          <div className="chat-bar" aria-hidden><i style={{ width: pct(pros) }} /><b style={{ left: usual === null ? '50%' : pct(usual) }} /></div>
          <p><strong>{pct(pros)} won</strong> <SampleCountBadge n={pros[0]} of={of} /> <span className="tac-dim">Usual: {usual === null ? '50%' : pct(usual)}</span></p>
          <p className="chat-verdict" data-result={result}><Icon size={13} aria-hidden /> {text}</p>
        </>
      )}
      {found.own !== null && (
        <p className="tac-dim">
          {own}: won {found.own[1]} of {found.own[0]} rounds like this.
          {found.own[0] < LOW_SAMPLE_THRESHOLD && <span className="pill pill--low"><AlertTriangle size={11} aria-hidden /> Low sample</span>}
        </p>
      )}
    </li>
  )
}
