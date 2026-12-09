/* A doc's checks: every figure through the slide schema with the doc's limits, and the doc's own rules (a title, one
   id per heading or figure, links that land). They report; they never change the doc. */
import { LINK_ONLY, withoutFrom } from '../linked.js'
import { checkFields, validateComponent, type FieldDef, type Limits } from '../slides/schema.js'
import { resolveAccent } from '../slides/colours.js'
import { DIAGRAM_DOC } from '../components/diagram-frames.js'
import type { Validation } from '../types.js'
import { plain } from '../slides/schema.js'
import { depthOf, flatBlocks } from './nest.js'
import { MAX_LIST_DEPTH, type Doc } from './types.js'

/** A doc figure takes its own height and a table scrolls in its frame, so the caps only stop a runaway table (200 rows,
    12 columns) and a long cell is advice. A diagram is checked in the doc's own frame, at the doc's text sizes. */
export const DOC_LIMITS: Limits = { tableRows: 200, tableCols: 12, fixedHeight: false, cellError: false, diagram: DIAGRAM_DOC }
export const CALLOUT_FIELDS: Record<string, FieldDef> = {
  tone: { type: 'enum', desc: '`note`: context to keep in mind. `decision`: what was decided. `risk`: what could go wrong.', required: true, values: ['note', 'decision', 'risk'] },
  label: { type: 'text', desc: 'Optional label in place of Note, Decision or Risk.', max: 24 },
  text: { type: 'markup', desc: 'The callout, one or two sentences.', required: true, max: 240 },
}
const LINK = /\]\(#([\w-]+)\)/g

/** Every string inside a value: where a link can be written. */
const strings = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [])

export function validateDoc(doc: Doc, opts?: { /** Default true (agents). False: limits and layout become warnings so Save never blocks. */ strict?: boolean }): Validation {
  const out: Validation = { errors: [], warnings: [] }
  if (!doc.title.trim()) out.errors.push("title: required. The doc's title, in the front matter.")
  if (doc.theme && doc.theme !== 'ink' && doc.theme !== 'paper') out.errors.push(`theme: "${String(doc.theme)}" is not a theme. Use ink or paper.`)
  if (doc.accent !== undefined) {
    const err = /^#[0-9a-f]{6}$/i.test(doc.accent) ? resolveAccent(doc.theme === 'ink' ? 'ink' : 'paper', doc.accent).error : 'a colour as #RRGGBB.'
    if (err) out.errors.push(`accent: ${err}`)
  }
  for (const b of doc.blocks) {
    if (b.type !== 'alternatives') continue
    if (!b.blocks.length) out.errors.push(`#${b.id}: the shown alternative has no blocks. Remove the group, or dismiss this alternative.`)
    if (b.others.length < 1 || b.others.length > 3) out.errors.push(`#${b.id}: ${b.others.length} other alternatives; a group holds 1 to 3 besides the shown one.`)
    for (const x of b.blocks) if (x.type === 'alternatives') out.errors.push(`#${x.id}: a group of alternatives is inside another; they do not nest.`)
  }
  const blocks = flatBlocks(doc.blocks)
  const ids = blocks.flatMap((b) => (b.type === 'heading' || b.type === 'figure' ? [b.id] : []))
  new Set(ids.filter((id, i) => ids.indexOf(id) !== i)).forEach((id) => out.errors.push(`#${id}: used by more than one heading or figure.`))
  for (const b of blocks) {
    if ((b.type === 'bullets' || b.type === 'numbered') && depthOf(b) > MAX_LIST_DEPTH) out.errors.push(`list "${plain(b.items[0] ?? '').slice(0, 30)}": nests ${depthOf(b)} levels; ${MAX_LIST_DEPTH} at most.`)
    if (b.type !== 'figure') continue
    if (b.kind === 'callout' && 'from' in b.body) out.errors.push(`#${b.id}.${LINK_ONLY}`)
    const r = b.kind === 'callout' ? checkFields(CALLOUT_FIELDS, withoutFrom(b.body), 'consulting') : validateComponent(b.kind, b.body, 'consulting', DOC_LIMITS)
    r.errors.forEach((e) => out.errors.push(`#${b.id}.${e}`))
    r.warnings.forEach((w) => out.warnings.push(`#${b.id}.${w}`))
  }
  const known = new Set(ids), dead = new Set<string>()
  for (const s of strings(blocks)) for (const m of s.matchAll(LINK)) if (!known.has(m[1])) dead.add(m[1])
  dead.forEach((id) => out.warnings.push(`link #${id}: no heading or figure has this id.`))
  if (opts?.strict === false) {
    out.warnings.push(...out.errors)
    out.errors = []
  }
  return out
}
