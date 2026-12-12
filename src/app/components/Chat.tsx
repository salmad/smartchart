import { useLayoutEffect, useRef } from 'react'
import { Undo2 } from 'lucide-react'
import type { TraceStep } from '@/engine/agent/agent'
import type { Message } from '@/app/store'
import { WORKING } from '@/app/turn'
import { cn } from '@/app/lib/utils'
import { plain } from '@/engine/slides/schema'
import { config } from '@/app/config'
import { phaseLinesOf } from '@/app/phase'
import { FileChip } from './FileChip'
import { Glint, Thinking } from './Working'

/** What the chat is about: a deck's slides, or a doc. The words follow it; nothing else does. */
export type ChatAbout = 'deck' | 'doc'
const WORDS = {
  deck: { ask: 'What should change in this deck?', first: 'What should this slide say?', offline: 'The models are not reachable right now. You can still browse and pick slides.' },
  doc: { ask: 'What should change in this doc?', first: 'What should change in this doc?', offline: 'The models are not reachable right now. You can still read and edit the doc.' },
} as const

interface Props {
  messages: Message[]; offline: boolean
  /** Undo an agent turn (back to the deck before it); null when the decks' store keeps no versions. */
  onUndo: ((turn: string) => void) | null
  /** A turn runs or a slide is being edited: Undo waits. */
  busy: boolean
  /** Nothing made yet (a deck with no slides): the empty chat asks for the first one. */
  fresh: boolean
  about?: ChatAbout
}

/** The conversation, newest at the bottom. */
export function Chat({ messages, offline, onUndo, busy, fresh, about = 'deck' }: Props) {
  const thread = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (thread.current) thread.current.scrollTop = thread.current.scrollHeight }, [messages, offline])

  return (
    <div ref={thread} className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto px-[18px] py-5 max-[900px]:px-4">
      {/* No messages yet: the question the first one answers. The composer's placeholder says how. */}
      {!messages.length && <h2 className="app-title text-[24px]">{fresh ? WORDS[about].first : WORDS[about].ask}</h2>}
      {messages.map((m, k) => <Bubble key={k} m={m} onUndo={onUndo} busy={busy} />)}
      {offline && <p className="text-[13px] text-ink-2">{WORDS[about].offline}</p>}
    </div>
  )
}

function Bubble({ m, onUndo, busy }: { m: Message; onUndo: Props['onUndo']; busy: boolean }) {
  if (m.kind === 'user') {
    return (
      <div className="flex max-w-[88%] flex-col items-end gap-1.5 self-end animate-in fade-in-0 slide-in-from-bottom-2 duration-300 ease-out-strong">
        {m.files?.map((f, k) => <FileChip key={k} name={f.name} about={f.about} />)}
        {m.text && <div className="whitespace-pre-wrap rounded-[12px_12px_4px_12px] border border-line bg-raise px-[13px] py-2.5">{m.text}</div>}
      </div>
    )
  }
  // Traces (which model did what, and how long it took) are for debugging, not for the person writing a deck.
  const working = m.kind === 'bot' && !m.text && m.sub === WORKING, trace = config.debug ? m.trace ?? [] : []
  return (
    <div className="grid gap-2 animate-in fade-in-0 slide-in-from-bottom-2 duration-300 ease-out-strong">
      {/* Occam's words only: slide markup a reply quotes shows as the words it marks (spec 005). */}
      {replyText(m.text).split(/\n{2,}/).filter((p) => p.trim()).map((p, k) => <p key={k} className={cn('whitespace-pre-line', m.kind === 'error' ? 'text-bad' : 'text-ink')}>{p.trim()}</p>)}
      {m.sub && !(working && trace.length) && (working || config.debug || m.trace === undefined) && <p className="flex items-center gap-2 text-[13px] text-ink-2">{working && <Glint />}{working ? <Thinking lines={phaseLinesOf(m.trace)} /> : m.sub}</p>}
      {trace.length > 0 && <Trace trace={trace} pending={working} />}
      {/* As Cursor's checkpoints: the deck as it was before this request, one click away. Versions keeps the rest. */}
      {m.turn && onUndo && (m.undone
        ? <p className="text-[12.5px] text-ink-3">Undone</p>
        : <button type="button" disabled={busy} onClick={() => m.turn && onUndo(m.turn)} title="Put the slides back as they were before this request"
            className="flex w-fit cursor-pointer items-center gap-1.5 text-[12.5px] text-ink-3 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-45">
            <Undo2 aria-hidden className="size-3.5" strokeWidth={1.75} />Undo
          </button>)}
    </div>
  )
}

function Trace({ trace, pending }: { trace: TraceStep[]; pending: boolean }) {
  const row = 'grid grid-cols-[96px_1fr_auto] items-baseline gap-2 text-[12.5px] text-ink-2'
  const step = 'font-mono text-[11px] font-medium uppercase leading-[1.6] tracking-[.04em]'
  return (
    <ul className="grid gap-0.5 border-l border-line-2 pl-3">
      {trace.map((t, k) => (
        <li key={k} className={row}>
          <b className={cn(step, 'text-ink')}>{t.step}</b>
          <span className="[overflow-wrap:anywhere]">{t.detail} <i className="not-italic text-ink-3">· {t.model}</i></span>
          <em className="whitespace-nowrap font-mono text-[11px] not-italic leading-[1.6] text-ink-3">{t.ms ? `${(t.ms / 1000).toFixed(1)}s` : ''}</em>
        </li>
      ))}
      {pending && <li className={cn(row, 'text-ink-3')}><b className={step}>Working…</b></li>}
    </ul>
  )
}

/** A reply as the maker reads it: highlight, colour, bold and link markup out, the words kept, line breaks kept. */
export const replyText = (text: string): string => text.split('\n').map(plain).join('\n')
