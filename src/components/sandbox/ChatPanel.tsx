import type { FormEvent } from 'react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, Equal, Send, Sparkles } from 'lucide-react'

import type { ChatAnswer, Found, Rate } from '../../coach/chat.ts'
import { checkText, QUESTION_MAX, share, TURNS_SENT, verdict } from '../../coach/chat.ts'
import type { CoachAsk } from '../../coach/facts.ts'
import { isBad } from '../../coach/facts.ts'
import { PLACES } from '../../coach/places.ts'
import type { Coaching } from '../../data/coach.ts'
import { askChat } from '../../data/coach.ts'
import type { Loss } from '../../data/losses.ts'
import { OWN_TEAMS } from '../../data/losses.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { mapName } from '../../data/teams.ts'
import { LOW_SAMPLE_THRESHOLD } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { SampleCountBadge } from '../common/SampleBadges.tsx'
import { glide } from '../common/glide.ts'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'

interface Message { readonly question: string; readonly reply: ChatAnswer | 'waiting' | 'busy' | 'failed' }
/**
 * Chats are kept until the page closes, one for each match. They live outside
 * the panel, so an answer also arrives while another tab is open.
 */
const chats = new Map<string, readonly Message[]>()
const NO_MESSAGES: readonly Message[] = []
const watchers = new Set<() => void>()
const watch = (changed: () => void) => {
  watchers.add(changed)
  return () => void watchers.delete(changed)
}
function save(id: string, messages: readonly Message[]) {
  chats.set(id, messages)
  for (const changed of watchers) changed()
}

const isAnswer = (reply: Message['reply']): reply is ChatAnswer => typeof reply === 'object'
const pct = (rate: Rate) => `${Math.round(100 * share(rate))}%`

/** Questions for this match, so nobody starts with an empty box. */
function starters(loss: Loss, coaching: Coaching): readonly string[] {
  const flash = ['kay/o', 'breach', 'skye', 'sova', 'fade'].find((a) => loss.agents.includes(a)) ?? loss.agents[0]!
  const weak = coaching.fix.find((a) => isBad(a.fact))
  return [
    `What if ${agentName(flash)} goes A and 4 go B on attack?`,
    PLACES[loss.map]!.includes('C Site') ? 'Is 2 on A, 1 on B and 2 on C a good defense?' : 'Is 3 on A and 2 on B a good defense?',
    ...(weak === undefined ? [] : [`How do we fix this: ${weak.title.toLowerCase()}?`]),
  ]
}

export function ChatPanel({ loss, coaching, match }: { readonly loss: Loss; readonly coaching: Coaching; readonly match: CoachAsk }) {
  const messages = useSyncExternalStore(watch, () => chats.get(loss.id) ?? NO_MESSAGES)
  const [text, setText] = useState('')
  const last = useRef<HTMLLIElement>(null)
  const panel = useRef<HTMLElement>(null)
  const waiting = messages.at(-1)?.reply === 'waiting'
  useEffect(() => glide(last.current ?? panel.current!, 'top'), [messages])

  const ask = (question: string, earlier = messages) => {
    const show = (reply: Message['reply']) => save(loss.id, [...earlier, { question, reply }])
    const before = earlier.flatMap(({ question: q, reply }) => (isAnswer(reply) ? [{ question: q, answer: reply.answer }] : [])).slice(-TURNS_SENT)
    show('waiting')
    setText('')
    askChat({ match, question, before }).then(show, (error: Error) => show(error.message === 'busy' ? 'busy' : 'failed'))
  }
  const send = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim() !== '' && !waiting) ask(text.trim())
  }
  return (
    <section className="chat" ref={panel}>
      <h3 className="panel__title"><Sparkles size={14} aria-hidden /> Ask about this match</h3>
      <p className="tac-dim">Try an idea, such as who goes where. The AI looks up how often pro teams won with it on {mapName(loss.map)}.</p>
      {messages.length === 0 && (
        <div className="chat-starters">{starters(loss, coaching).map((q) => <button key={q} onClick={() => ask(q)}>{q}</button>)}</div>
      )}
      <ol className="chat-list" aria-live="polite">
        {messages.map(({ question, reply }, i) => (
          <li key={i} ref={i === messages.length - 1 ? last : undefined}>
            <p className="chat-question rise">{question}</p>
            {reply === 'waiting' ? <p className="chat-waiting">Looking at pro rounds</p>
              : reply === 'busy' ? <p className="tac-dim">Too many questions for now. Try again in an hour.</p>
              : reply === 'failed' ? (
                <p className="tac-dim">
                  The AI did not answer. {i === messages.length - 1 && <button onClick={() => ask(question, messages.slice(0, -1))}>Try again</button>}
                </p>
              ) : <Reply reply={reply} own={OWN_TEAMS.find((t) => t.id === loss.team)!.name} />}
          </li>
        ))}
      </ol>
      <form className="chat-form" onSubmit={send}>
        <input value={text} maxLength={QUESTION_MAX} onChange={(e) => setText(e.target.value)} placeholder="KAY/O to A and 4 on B?" aria-label="Your question" />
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
      {reply.tips.length > 0 && <><h4>Do this</h4><ol className="chat-tips">{reply.tips.map((tip) => <li key={tip}>{tip}</li>)}</ol></>}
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
