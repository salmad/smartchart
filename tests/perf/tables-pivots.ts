/* T062: the tables-pivots plan's performance goals, measured in-process through the real tool path on the in-memory db
   (no network, no database latency). A pivot over 2,000 rows: well under a frame (16 ms). Recalculate of every linked
   figure in a 30-slide deck, in one request: under 2 s.
   Run from the repo root:  npx vite-node tests/perf/tables-pivots.ts */
import { runTool } from '../../api/_lib/deck-service'
import { pivotBody, pivotResult } from '../../src/engine/roadmaps/pivot'
import { fakeJev, seedUser } from '../unit/fakes'
import { fakeDb } from '../unit/fake-db'

const ROWS = 2000, SLIDES = 30, RUNS = 50
const STAGES = ['Intro', 'Pitched', 'DD', 'Term sheet', 'Committed', 'Passed']
const ann = { id: 'u_ann', email: 'ann@x.y', name: 'Ann' }
// The clock moves a minute per call, so the per-minute call limit never applies: this measures the work, not the limit.
let clock = Date.parse('2026-12-08T09:00:00Z')
const db = fakeDb(), deps = { db, origin: 'https://app.test', jev: fakeJev(), now: () => clock }
await seedUser(db, ann)
const ws = await db.createWorkspace(ann.id, 'Acme')
const ok = async (name: string, input: unknown) => {
  clock += 61_000
  const r = await runTool(name, input, { user: ann, client: 'perf', key: 'k' }, deps)
  if (!r.ok) throw new Error(`${name}: ${r.error.message}`)
  return r.result
}
const ms = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return { median: +s[Math.floor(s.length / 2)].toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), max: +s[s.length - 1].toFixed(2) } }

// A CRM of 2,000 rows: stage, cheque and last contact spread over twelve months.
const table = String((await ok('create_table', { name: 'Investors', preset: 'investors', request: 'perf', workspace: ws })).table)
for (let i = 0; i < ROWS; i += 100) {
  await ok('write_rows', { table, action: 'create', request: 'perf', rows: Array.from({ length: 100 }, (_, j) => {
    const n = i + j
    return { title: `Fund ${n + 1}`, values: { Stage: STAGES[n % 6], Cheque: 100000 + (n * 7919) % 2000000, 'Last contact': `2026-${String((n % 12) + 1).padStart(2, '0')}-${String((n % 27) + 1).padStart(2, '0')}` } }
  }) })
}
const PIVOTS = {
  'sum by stage (chart)': { name: 'Pipeline by stage', rows: 'Stage', value: { op: 'sum', column: 'Cheque' }, exclude: { Stage: 'Passed' }, form: 'chart' },
  'stage × month (table)': { name: 'Stage by month', rows: 'Stage', split: { column: 'Last contact', bucket: 'month' }, value: { op: 'avg', column: 'Cheque' }, form: 'table' },
  'total (number)': { name: 'Pipeline', rows: null, value: { op: 'sum', column: 'Cheque' }, exclude: { Stage: 'Passed' }, form: 'number' },
}
for (const p of Object.values(PIVOTS)) await ok('write_pivot', { table, action: 'create', pivot: p, request: 'perf' })
const loaded = await db.getRoadmap(ann.id, table)
if (!loaded) throw new Error('no table')
console.log(`Table: ${loaded.issues.length} rows`)

// Pivot: compute and shape, as the pivot view does, many times.
const pivotTimes: Record<string, ReturnType<typeof ms>> = {}
for (const [label, def] of Object.entries(PIVOTS)) {
  const p = loaded.roadmap.pivots.find((x) => x.name === def.name)
  if (!p) throw new Error(def.name)
  const times: number[] = []
  for (let i = 0; i < RUNS + 5; i++) {
    const t = performance.now(), r = pivotResult(loaded, p, loaded.members, '2026-12-08')
    if ('broken' in r) throw new Error(r.broken)
    pivotBody(r, p.form, p.name)
    if (i >= 5) times.push(performance.now() - t)
  }
  pivotTimes[label] = ms(times)
}
console.log('Pivot over 2,000 rows (ms):', pivotTimes)

// Recalculate: a 30-slide deck, every slide linked (chart, table and number in turn), then one row changes.
const deckId = String((await ok('create_deck', { style: 'consulting', name: 'Board', workspaceId: ws })).deckId)
const forms = [['Pipeline by stage', 'chart'], ['Stage by month', 'table'], ['Pipeline', 'number']] as const
for (let i = 0; i < SLIDES; i++) {
  const [pivot, form] = forms[i % 3]
  await ok('recalculate', { deckId, from: { table, pivot, form }, after: 'end', ...(form === 'number' ? {} : { title: `Slide ${i + 1}: the pipeline holds` }), request: 'perf' })
}
const recalcTimes: number[] = []
for (let i = 0; i < 5; i++) {
  await ok('write_rows', { table, action: 'update', rows: [{ row: 'INV-1', values: { Cheque: 500000 + i * 100000 } }], request: 'perf' })
  const t = performance.now()
  const r = await ok('recalculate', { deckId, all: true, request: 'recalculate the deck' }) as { figures: { recalculated?: true }[] }
  recalcTimes.push(performance.now() - t)
  if (r.figures.filter((f) => f.recalculated).length !== SLIDES) throw new Error('not every slide recalculated')
}
console.log(`Recalculate all ${SLIDES} slides, one request (ms):`, ms(recalcTimes), recalcTimes.map((x) => Math.round(x)))
