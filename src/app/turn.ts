/* One agent turn and the checks after it, as plain functions: the UI only dispatches and renders.
   The agent works on its own copy of the deck; every applied write shows at once. Before the reply shows,
   the slides written this turn get their checks, and the reply points the user at what failed. */
import { briefOf, withFiles, type Attached } from './files'
import { runTurn, type AgentDeck, type MeasureFn, type TraceStep } from '@/engine/agent/agent'
import { add, type Candidate } from '@/engine/alternatives'
import { judgmentChecks, nudge, ruleChecks, withNudge, type Check } from '@/engine/agent/checks'
import type { Slide } from '@/engine/types'
import type { createMeasurer } from './measure'
import { deckOf, type Action, type AppState } from './state'
import type { Item, Message } from './store'

export interface TurnDeps {
  measurer: ReturnType<typeof createMeasurer>; dispatch: (a: Action) => void; getState: () => AppState
  models?: Parameters<typeof runTurn>[0]['models']; judge?: typeof judgmentChecks
}
/** `turn`: the id the turn's save carries, so its version can be found for Undo; set when slides were written. */
export interface TurnRecord { turn?: string; request: string; reply?: string; error?: string; trace: TraceStep[]; modelCalls?: number; toolCalls?: number; ms: number; pre?: { intent: string; p: number }; written?: string[]; items: Item[]
  /** A close call's runner-up, made after the reply (spec 003, US4). Resolves to a function that adds it beside the
      slide, if the slide is still as written, and says whether it did; null when no runner-up passed its checks. */
  runnerUp?: Promise<(() => boolean) | null> }

/** The bot message's sub line while the turn runs. */
export const WORKING = 'Working…'
/** What the chat shows for a failed turn: known API errors as a sentence, anything else as it came. */
function readable(msg: string): string {
  if (/rate limit|"1302"|\b429\b/i.test(msg)) return 'the model is busy right now. Wait a few seconds and send it again.'
  if (/"signin"|Sign in to make slides/i.test(msg)) return 'your session ended. Sign in again, then send it again.'
  if (/timed? ?out|aborted/i.test(msg)) return 'the model did not answer in time. Send it again in a moment.'
  return msg
}
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export async function sendTurn(input: string, deps: TurnDeps, files: Attached[] = [], intent?: 'alternatives'): Promise<TurnRecord> {
  const { measurer, dispatch, getState, models, judge = judgmentChecks } = deps
  // Attached files go to the agent in full; the chat shows them as chips, and routing reads only their start.
  const ask = input.trim(), text = withFiles(ask, files), brief = briefOf(ask, files)
  const start = getState(), t0 = performance.now(), trace: TraceStep[] = []
  // The agent mutates its history and working set; it gets copies, and the state takes them back at the end.
  const history = structuredClone(start.history), working = new Set(start.working)

  dispatch({ type: 'set', patch: { busy: true, edited: [] } })
  dispatch({ type: 'message', message: { kind: 'user', text: ask, ...(files.length ? { files: files.map(({ name, about }) => ({ name, about })) } : {}) } })
  dispatch({ type: 'message', message: { kind: 'bot', text: '', sub: WORKING, trace: [] } })
  const botAt = getState().messages.length - 1
  const setBot = (m: Message) => { const messages = getState().messages.slice(); messages[botAt] = m; dispatch({ type: 'set', patch: { messages } }) }
  const log = (step: TraceStep) => { trace.push(step); setBot({ kind: 'bot', text: '', sub: WORKING, trace: trace.slice() }) }

  const adeck: AgentDeck = { style: start.style, theme: start.theme, name: start.name, comments: structuredClone(start.comments), slides: start.items.map((it) => ({ id: it.id, slide: it.slide, issues: it.errors || [], warnings: it.warnings || [], checks: it.checks || [], ...(it.alts ? { alts: it.alts } : {}) })) }
  const cur = start.items[start.current]
  const sync = (d: AgentDeck, focusId?: string) => {
    const items: Item[] = d.slides.filter((s): s is typeof s & { slide: Slide } => !!s.slide)
      .map((s) => ({ id: s.id, slide: s.slide, status: s.issues.length ? 'draft' : 'ok', errors: s.issues, warnings: s.warnings, checks: s.checks || [], checksPending: false, ...(s.alts ? { alts: s.alts } : {}) }))
    dispatch({ type: 'items', items, focusId })
    // Comments the agent resolved this turn.
    if (d.comments && d.comments !== getState().comments) dispatch({ type: 'set', patch: { comments: d.comments } })
    // The name the agent gave the deck (spec 004).
    if (d.name && d.name !== getState().name) dispatch({ type: 'set', patch: { name: d.name } })
  }
  // The agent's deck may hold a reserved slide with no JSON yet: measure within the slides that exist.
  const measure: MeasureFn = Object.assign((slide: Slide, index: number) => {
    const list = adeck.slides.map((s, i) => (i === index ? slide : s.slide))
    const d = { ...deckOf(getState()), slides: list.filter((s): s is Slide => !!s) }, at = list.slice(0, index).filter(Boolean).length
    const issues = measurer.measure(slide, d, at)
    measure.lines = measurer.lines; measure.warnings = measurer.warnings
    return issues
  }, { lines: 1, warnings: [] as string[] })

  try {
    const r = await runTurn({ text, ask, brief, deck: adeck, history, working, selection: cur ? { slideId: cur.id } : null, edited: start.edited, measure, log, onChange: sync, models, intent })
    sync(adeck, r.written.at(-1) || getState().items[getState().current]?.id)
    dispatch({ type: 'items', items: recheckRules(getState(), measurer) })
    // Checks before the reply: what failed on the slides just written becomes a nudge in the reply. Alternatives
    // leaves the shown slide as it was, so it has nothing new to check.
    const checked = r.pre?.intent === 'alternatives' ? [] : r.written
    const tc = performance.now(), checks = (await Promise.all(checked.map((id) => runChecks(id, deps, judge)))).flat()
    if (checked.length) log({ step: 'Checks', model: 'Jev', ms: Math.round(performance.now() - tc), detail: `${checks.filter((c) => !c.ok).length} to look at` })
    const reply = withNudge(r.reply, nudge(checks))
    // The history holds the reply as shown, so "fix that" next turn knows what "that" is.
    const last = history.at(-1)
    if (last?.role === 'assistant' && !last.tool_calls?.length) last.content = reply
    const replyMs = Math.round(performance.now() - t0), secs = (replyMs / 1000).toFixed(1)
    const turn = r.written.length ? `t_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` : undefined
    setBot({ kind: 'bot', text: reply, sub: `${plural(r.modelCalls, 'model call')} · ${plural(r.toolCalls, 'tool call')} · ${secs}s`, trace, ...(turn ? { turn } : {}) })
    dispatch({ type: 'set', patch: { busy: false, history, working } })
    const close = r.closeCall, made = close && getState().items.find((it) => it.id === close.slideId)?.slide
    const runnerUp = close && made ? close.run().then((found) => (found.length ? () => addRunnerUp(close.slideId, made, found, deps) : null), () => null) : undefined
    return { turn, request: text, reply, trace, modelCalls: r.modelCalls, toolCalls: r.toolCalls, ms: replyMs,
      pre: { intent: r.pre.intent, p: r.pre.p }, written: r.written, items: structuredClone(getState().items), ...(runnerUp ? { runnerUp } : {}) }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    setBot({ kind: 'error', text: `Something went wrong: ${readable(msg)}`, trace })
    // The agent's copy may end in a tool call with no result, which the next model call would reject: keep the start.
    dispatch({ type: 'set', patch: { busy: false, history: start.history, working: start.working } })
    return { request: text, error: msg, trace, ms: Math.round(performance.now() - t0), items: structuredClone(getState().items) }
  }
}

/** Adds a close call's runner-up beside the slide it was made for, unless the slide has changed since. */
function addRunnerUp(id: string, made: Slide, found: Candidate[], { dispatch, getState }: Pick<TurnDeps, 'dispatch' | 'getState'>): boolean {
  const it = getState().items.find((x) => x.id === id)
  if (!it || it.alts || JSON.stringify(it.slide) !== JSON.stringify(made)) return false
  const out = add(it, found, { by: 'Occam', trigger: 'close_call', at: Date.now() })
  if (!out.added.length || !out.holder.alts) return false
  const alts = out.holder.alts
  dispatch({ type: 'items', items: getState().items.map((x) => (x.id === id ? { ...x, alts } : x)) })
  return true
}

/** Rule checks for every slide with the current code (or only the slides at `only`, the rest left as they are);
    judgment checks already made are kept. */
export function recheckRules(s: AppState, measurer: TurnDeps['measurer'], only?: ReadonlySet<number>): Item[] {
  const d = deckOf(s)
  return s.items.map((it, i) => {
    if (only && !only.has(i)) return it
    measurer.measure(it.slide, d, i)
    return { ...it, checks: [...ruleChecks(it.slide, s.style, measurer.lines), ...(it.checks || []).filter((c) => c.id.startsWith('J'))], checksPending: false }
  })
}

/** Rule checks at once, then judgment checks (one Jev call) for one slide; returns them all. */
export async function runChecks(id: string, { measurer, dispatch, getState }: TurnDeps, judge: typeof judgmentChecks): Promise<Check[]> {
  const update = (patch: Partial<Item>) => dispatch({ type: 'items', items: getState().items.map((it) => (it.id === id ? { ...it, ...patch } : it)) })
  const s = getState(), i = s.items.findIndex((it) => it.id === id), item = s.items[i]
  if (!item) return []
  measurer.measure(item.slide, deckOf(s), i)
  const rules = ruleChecks(item.slide, s.style, measurer.lines)
  update({ checks: rules, checksPending: true })
  let checks: Check[]
  try { checks = [...rules, ...(await judge(item.slide, s.style)).checks] }
  catch (e) { checks = [...rules, { id: 'J', ok: false, msg: `judgment checks failed: ${e instanceof Error ? e.message : String(e)}` }] }
  update({ checks, checksPending: false })
  return checks
}
