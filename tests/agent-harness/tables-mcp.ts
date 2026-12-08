/* Tables over MCP (tables-pivots spec, User Story 6, SC-008): a model, given only the MCP instructions and tools, makes an
   investor CRM, adds eight funds, makes a pivot and links it into the user's doc; later it recalculates the user's board
   deck and says which titles to check. Everything runs through the real MCP handler in this process, on the in-memory Db
   (no account or database is touched); the model is OpenRouter's (OPENROUTER_API_KEY from .env, OPENROUTER_MODEL or
   Haiku; metered). Code checks only: the table, rows, pivot and links are compared with what a maker would make.
   Run from the repo root:  npx vite-node tests/agent-harness/tables-mcp.ts [--steps=60]
   Writes tests/agent-harness/results-tables.json. */
import { readFileSync, writeFileSync } from 'node:fs'
import { mcpHandler } from '../../api/_lib/mcp'
import { parseDoc } from '../../src/engine/docs/parse'
import type { LinkedBody } from '../../src/engine/linked'
import { INSTRUCTIONS } from '../../src/engine/tools/instructions'
import { TOOLS, openAiView } from '../../src/engine/tools'
import { fakeDb } from '../unit/fake-db'
import { fakeJev } from '../unit/fakes'

const env = Object.fromEntries(readFileSync('.env', 'utf8').split('\n').flatMap((l) => { const m = /^([A-Z_]+)=(.*)$/.exec(l.trim()); return m ? [[m[1], m[2].replace(/^["']|["']$/g, '')]] : [] }))
const KEY = env.OPENROUTER_API_KEY, MODEL = env.OPENROUTER_MODEL || 'anthropic/claude-haiku-5.5'
if (!KEY) throw new Error('OPENROUTER_API_KEY is not in .env')
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')))
const MAX_STEPS = Number(args.steps || 60)

// The eight funds of the request, as the maker typed them.
const FUNDS = [
  ['Northwind Capital', 'Intro', 250000], ['Halcyon Partners', 'Intro', 500000], ['Larch Ventures', 'Pitched', 750000], ['Copperleaf', 'DD', 1500000],
  ['Ironbark Fund', 'DD', 1000000], ['Quarry Hill', 'Term sheet', 2000000], ['Saltmarsh VC', 'Pitched', 400000], ['Tamarind Growth', 'Passed', 1250000],
] as const
const money = (n: number) => (n >= 1e6 ? `£${n / 1e6}m` : `£${n / 1e3}k`)
const ASK_1 = `Make me an investor CRM, add these eight funds, then chart cheque size by stage in my investor update doc.\n${FUNDS.map(([f, s, c]) => `- ${f}: ${s}, ${money(c)} cheque`).join('\n')}`
const ASK_2 = 'Recalculate the figures in my board deck.'
const BOARD_TITLE = 'DD and term sheets hold most of the pipeline'

interface Msg { role: 'system' | 'user' | 'assistant' | 'tool'; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]; tool_call_id?: string }
interface Check { id: string; ok: boolean; msg: string }

async function chat(messages: Msg[]): Promise<Msg> {
  for (let attempt = 0; ; attempt++) {
    const j = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, messages, tools: TOOLS.map(openAiView), tool_choice: 'auto', temperature: 0.3, max_tokens: 6000 }), signal: AbortSignal.timeout(180_000) })
      .then((r) => r.json() as Promise<{ choices?: { message: Msg }[]; error?: unknown }>).catch((e: unknown) => ({ error: String(e) }))
    if (j.choices?.[0]) return j.choices[0].message
    if (attempt >= 2) throw new Error(`model: ${JSON.stringify(j.error ?? j).slice(0, 200)}`)
    await new Promise((ok) => setTimeout(ok, 2000 * (attempt + 1)))
  }
}

const db = fakeDb(), handle = mcpHandler({ userFrom: async () => ({ id: 'u1', email: 'harness@example.com', name: 'Harness', via: 'key' }), db: () => db, jev: fakeJev(), allowedOrigins: ['https://harness.test'] })
let rpc = 0
async function call(name: string, input: unknown) {
  const res = await handle(new Request('https://harness.test/mcp/v1', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://harness.test', authorization: 'Bearer harness' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpc, method: 'tools/call', params: { name, arguments: input } }) }))
  const j = await res.json() as { result?: { isError?: boolean; content: { text: string }[]; structuredContent?: Record<string, unknown> }; error?: { message: string } }
  return { error: j.result?.isError || !!j.error, text: j.result?.content[0]?.text ?? j.error?.message ?? '', result: j.result?.structuredContent ?? {} }
}
/** The maker's own calls (setup and read-back): they must work. */
async function maker(name: string, input: unknown): Promise<Record<string, unknown>> {
  const r = await call(name, input)
  if (r.error) throw new Error(`${name}: ${r.text}`)
  return r.result
}

type Step = { turn: number; tool: string; input: unknown; error: boolean; said?: string }
const steps: Step[] = [], replies: string[] = []
const messages: Msg[] = [{ role: 'system', content: INSTRUCTIONS }]
async function turn(n: number, ask: string) {
  messages.push({ role: 'user', content: ask })
  for (let step = 0; step < MAX_STEPS; step++) {
    const m = await chat(messages)
    messages.push({ role: 'assistant', content: m.content ?? '', ...(m.tool_calls?.length ? { tool_calls: m.tool_calls } : {}) })
    if (!m.tool_calls?.length) { replies.push(m.content ?? ''); return }
    for (const c of m.tool_calls) {
      let input: unknown = {}
      try { input = JSON.parse(c.function.arguments || '{}') } catch { /* the tool reports bad input */ }
      const out = await call(c.function.name, input)
      steps.push({ turn: n, tool: c.function.name, input, error: out.error, ...(out.error ? { said: out.text.slice(0, 300) } : {}) })
      messages.push({ role: 'tool', tool_call_id: c.id, content: out.text.slice(0, 12000) })
    }
  }
  replies.push('(ran out of steps)')
}

const t0 = Date.now(), checks: Check[] = []
const check = (id: string, ok: boolean, msg: string) => checks.push({ id, ok, msg })

// The user's doc, already there.
const docId = String((await maker('create_doc', { title: 'Investor update', markdown: '## November\n\nWe met twelve funds this month; three are in diligence.' })).docId)

// Turn 1: the CRM, the pivot and the linked figure.
await turn(1, ASK_1)
const tables = (await maker('list_tables', {})).tables as { table: string; name: string }[]
check('one table', tables.length === 1, `${tables.length} tables: ${tables.map((t) => t.name).join(', ')}`)
const table = tables[0]?.table
const got = table ? await maker('get_table', { table }) : {}
const columns = JSON.stringify(got)
check('investors preset', /"Stage"/.test(columns) && /"Cheque"/.test(columns), 'Stage and Cheque columns')
const rows = table ? ((await maker('list_rows', { table, limit: 100 })).rows as { title: string; values?: Record<string, unknown> }[]) : []
const wrong = FUNDS.filter(([f, s, c]) => { const r = rows.find((x) => x.title === f); return !r || r.values?.Stage !== s || Number(r.values?.Cheque) !== c })
check('eight funds, exact', rows.length === 8 && !wrong.length, `${rows.length} rows; wrong or missing: ${wrong.map((w) => w[0]).join(', ') || 'none'}`)
type PivotDef = { id: string; name: string; rows?: unknown; value?: { op: string; column?: string } }
const pivots: PivotDef[] = []
for (const p of (got.pivots ?? []) as { id: string }[]) pivots.push((await maker('get_pivot', { table, pivot: p.id })).pivot as PivotDef)
const pivot = pivots.find((p) => JSON.stringify(p.rows ?? '').includes('Stage') && p.value?.column === 'Cheque')
check('pivot: cheque by stage', !!pivot, pivot ? `${pivot.name}: ${pivot.value?.op} of Cheque by Stage` : `pivots: ${JSON.stringify(pivots)}`)
const doc = parseDoc(String((await maker('get_doc', { docId })).markdown)).doc
const linked = doc.blocks.flatMap((b) => (b.type === 'figure' && (b.body as LinkedBody).from ? [{ id: b.id, kind: b.kind, from: (b.body as LinkedBody).from }] : []))
const fig = linked.find((f) => f.from?.table === table && f.from?.pivot === pivot?.id)
check('linked chart in the doc', !!fig && fig.kind === 'chart', fig ? `${fig.id}: ${fig.kind}` : `linked figures: ${JSON.stringify(linked)}`)
check('doc text kept', doc.blocks.some((b) => b.type === 'paragraph' && /twelve funds/.test(b.text)), 'the November paragraph is still there')
const tablesTools = new Set(steps.filter((s) => s.turn === 1).map((s) => s.tool))
check('read the table guide', steps.some((s) => s.tool === 'get_guide' && JSON.stringify(s.input).includes('table')), 'get_guide style "table" before the first table write')
check('linked through recalculate', tablesTools.has('recalculate'), [...tablesTools].join(', '))
if (fig) {
  // The figure holds what the pivot shows now: a recalculation finds nothing to change.
  const r = await maker('recalculate', { docId, figure: fig.id, request: 'harness: compare with the pivot' }) as { figures: { changed?: unknown }[] }
  check('figure matches the pivot', !r.figures[0]?.changed, JSON.stringify(r.figures[0]))
}

// Between turns, as the maker: a board deck with a slide linked to the agent's pivot, then a cheque changes.
const deckId = String((await maker('create_deck', { style: 'consulting', name: 'Board deck' })).deckId)
let slideId = ''
if (table && pivot) {
  const made = await maker('recalculate', { deckId, from: { table, pivot: pivot.id, form: 'chart' }, after: 'end', title: BOARD_TITLE, request: 'put the pipeline on a slide' }) as { figures: { slideId: string }[] }
  slideId = made.figures[0].slideId
  const quarry = rows.find((r) => r.title === 'Quarry Hill') as { key?: string } | undefined
  await maker('write_rows', { table, action: 'update', rows: [{ row: quarry?.key ?? 'Quarry Hill', values: { Cheque: 3000000 } }], request: 'Quarry Hill raised their cheque' })
}

// Turn 2: recalculate the deck and say which titles to check.
await turn(2, ASK_2)
const recalcs = steps.filter((s) => s.turn === 2 && s.tool === 'recalculate' && !s.error)
check('recalculated the deck', recalcs.some((s) => JSON.stringify(s.input).includes(deckId)), `${recalcs.length} recalculate calls`)
if (slideId) {
  const read = await maker('read_slide', { deckId, slideId }) as { slide: { title?: string }; from?: { changed?: unknown[] } }
  check('slide recalculated', !!read.from?.changed?.length, JSON.stringify(read.from?.changed ?? null))
  check('title left to the user', read.slide.title === BOARD_TITLE, `title: ${read.slide.title}`)
}
check('reply names the title to check', /title/i.test(replies[1] ?? ''), (replies[1] ?? '').slice(0, 300))

const out = { model: MODEL, ms: Date.now() - t0, ok: checks.every((c) => c.ok), checks, steps: steps.length, refused: steps.filter((s) => s.error), calls: steps.map((s) => `${s.turn}:${s.tool}`), replies }
writeFileSync('tests/agent-harness/results-tables.json', JSON.stringify(out, null, 1))
for (const c of checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.id}: ${c.msg}`)
console.log(`${steps.length} calls, ${out.refused.length} refused, ${Math.round(out.ms / 1000)} s`)
