/* Linked slides (?linked=1 on the review page, SC-007): a chart, table and number slide made from the Investors
   table's pivots as "From a table" makes them (pivotBody, then linkedSlide, then the write pipeline with no model
   answers, so every "auto" takes its fallback), each followed by its twin: the same data and words typed by hand.
   Only tests and the dev review page use it; never the gallery. */
import { autofix } from '@/engine/agent/autofix'
import { resolveAuto } from '@/engine/agent/resolve'
import type { JevFn } from '@/engine/agent/llm'
import type { LinkedForm } from '@/engine/linked'
import { pivotBody, pivotResult } from '@/engine/roadmaps/pivot'
import type { Pivot } from '@/engine/roadmaps/types'
import type { Chip } from '@/engine/roadmaps/view'
import { linkedSlide } from '@/engine/slides/links'
import type { Slide, Style } from '@/engine/types'
import { INVESTORS_STATE } from './tables'

const NOT_PASSED: Chip = { on: 'field', field: 'fld_stage', is: false, values: ['passed'] }
const PIPELINE: Pivot = { id: 'pv_stage', name: 'Pipeline by stage', rows: { column: 'fld_stage' }, split: null, value: { op: 'sum', field: 'fld_cheque' }, chips: [NOT_PASSED], form: 'chart' }
const COMMITTED: Pivot = { ...PIPELINE, id: 'pv_committed', name: 'Committed', rows: null, chips: [{ on: 'field', field: 'fld_stage', is: true, values: ['committed'] }], form: 'number' }
const AT = '2026-12-06T09:00:00.000Z'
const noAnswers: JevFn = async () => ({ _ms: 0 }) as Awaited<ReturnType<JevFn>>

/** The write pipeline a saved slide goes through, without measuring: autofix, "auto" resolved, autofix. */
async function written(s: Slide, style: Style): Promise<Slide> {
  const r = await resolveAuto(autofix(s, style).slide, style, noAnswers)
  return autofix(r.slide, style).slide
}

/** The slide "From a table" makes from `pivot`, with the maker's own words laid over. */
function linked(pivot: Pivot, form: LinkedForm, words: Partial<Slide>): Slide {
  const r = pivotResult(INVESTORS_STATE, pivot, [], '2026-12-06')
  if ('broken' in r) throw new Error(r.broken)
  const body = { ...(form === 'number' ? {} : { caption: pivot.name }), ...pivotBody(r, form, pivot.name), source: 'Investors', from: { table: INVESTORS_STATE.roadmap.id, pivot: pivot.id, form, at: AT } }
  const s = linkedSlide(body, form)
  // A number's caption is the maker's; its value stays the table's.
  return { ...s, ...words, ...(words.number && s.number ? { number: { ...s.number, caption: words.number.caption } } : {}) }
}

const STAGES = ['Intro', 'Pitched', 'DD', 'Term sheet', 'Committed', 'No stage']
const AMOUNTS = ['£0.8m', '£1.8m', '£2m', '£2m', '£1.3m', '£1.1m']

/** Linked, then hand-made, for a chart, a table and a number, in `style`. */
export async function linkedFor(style: Style): Promise<(Slide & { name: string })[]> {
  const c = style === 'consulting'
  const chartWords: Partial<Slide> = c
    ? { kicker: 'Fundraising', title: 'The pipeline reaches £8.8m, with [[DD]] and term sheets the largest stages', caption: 'Pipeline by stage · £m', takeaway: 'Four of six stages hold £1.3m or more.' }
    : { title: 'Pipeline', subtitle: '[[DD]] and term sheets lead.', caption: 'Pipeline by stage · £m', takeaway: 'Four stages over £1.3m.' }
  const tableWords: Partial<Slide> = c
    ? { kicker: 'Fundraising', title: 'Of the £8.8m pipeline, [[DD]] and term sheets hold £4m', caption: 'Pipeline by stage', takeaway: 'Half the pipeline is two stages from a cheque.' }
    // Six stages and a total fill a pitch table: the maker drops the caption the link gave it (the check says to).
    : { title: 'Pipeline', subtitle: '[[DD]] and term sheets hold £4m.', caption: undefined }
  const numberWords: Partial<Slide> = { number: { value: '', caption: c ? 'committed so far, from [[two]] of eleven investors in play.' : 'committed, from [[two]] investors.' } }
  // Typed by hand: the same data and words, with the choices the pipeline made for the linked slide.
  const handChart: Slide = { template: 'chart', ...chartWords, source: 'Investors', chart: { categories: STAGES, format: '£{v}m', series: [{ name: 'Cheque', mark: 'bar', values: [0.75, 1.75, 2, 2, 1.25, 1.05] }], highlight: { series: 0, index: 2 } } } as Slide
  const handTable: Slide = { template: 'table', ...tableWords, source: 'Investors', table: {
    columns: [{ label: 'Stage' }, { label: 'Cheque' }],
    rows: [...STAGES.map((s, i) => ({ cells: [s, AMOUNTS[i]], ...(s === 'DD' ? { focus: true } : {}) })), { cells: ['Total', '£8.8m'], style: 'total' }],
  } } as Slide
  const handNumber = { template: 'number', number: { value: '£1.3m', caption: numberWords.number?.caption ?? '' }, source: 'Investors' } as Slide
  const out: [string, Slide][] = [
    ['Linked chart', linked(PIPELINE, 'chart', chartWords)], ['Hand-made chart', handChart],
    ['Linked table', linked(PIPELINE, 'table', tableWords)], ['Hand-made table', handTable],
    ['Linked number', linked(COMMITTED, 'number', numberWords)], ['Hand-made number', handNumber],
  ]
  return Promise.all(out.map(async ([name, s]) => ({ ...(await written(s, style)), name })))
}
