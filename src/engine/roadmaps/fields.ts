import type { RoadmapOp } from './ops.js'
import type { FieldDef, FieldType, FieldValue, Issue, Roadmap, TableLayout } from './types.js'
import { MAX_FIELDS, MAX_OPTIONS } from './types.js'

export const FIELD_TYPES = new Set<FieldType>(['choice', 'text', 'number', 'date', 'person', 'url', 'email', 'checkbox'])
const FORMAT_KINDS = new Set(['plain', 'currency', 'percent'])

/** A link: http or https, a host, no spaces. */
export function isUrl(v: string): boolean {
  if (/\s/.test(v)) return false
  try {
    const u = new URL(v)
    return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname
  } catch {
    return false
  }
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const isEmail = (v: string): boolean => EMAIL_RE.test(v)

function normName(name: string): string {
  return name.trim().toLowerCase()
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function isIsoDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function checkFieldDefs(defs: FieldDef[]): 'ok' | string {
  if (defs.length > MAX_FIELDS) return `A table has at most ${MAX_FIELDS} fields.`
  const ids = new Set<string>()
  const names = new Set<string>()
  for (const def of defs) {
    if (typeof def.name !== 'string') return 'Every field needs a name.'
    const name = def.name.trim()
    if (!name) return 'Every field needs a name.'
    if (typeof def.id !== 'string') return 'Every field needs an id.'
    if (!def.id.trim()) return 'Every field needs an id.'
    if (ids.has(def.id)) return `Field id “${def.id}” is already used.`
    ids.add(def.id)
    const key = normName(name)
    if (names.has(key)) return `Field name “${name}” is already used.`
    names.add(key)
    if (typeof def.type !== 'string' || !FIELD_TYPES.has(def.type)) return `Field “${name}” has an unknown type.`
    if (def.type === 'choice') {
      const options = Array.isArray(def.options) ? def.options : []
      if (!options.length) return `Field “${name}” needs at least one option.`
      if (options.length > MAX_OPTIONS) return `Field “${name}” has at most ${MAX_OPTIONS} options.`
      const optIds = new Set<string>()
      const optNames = new Set<string>()
      for (const opt of options) {
        if (!opt.id.trim()) return `Field “${name}” has an option without an id.`
        if (optIds.has(opt.id)) return `Field “${name}” reuses option id “${opt.id}”.`
        optIds.add(opt.id)
        const on = normName(opt.name)
        if (!on) return `Field “${name}” has an option without a name.`
        if (optNames.has(on)) return `Field “${name}” reuses option name “${opt.name}”.`
        optNames.add(on)
      }
    } else if (def.options?.length) {
      return `Only choice fields have options.`
    }
    if (def.format !== undefined) {
      if (def.type !== 'number') return 'Only number fields have a format.'
      const f = def.format
      if (!f || typeof f !== 'object' || !FORMAT_KINDS.has(f.kind)) return `“${name}” is formatted as plain, currency or percent.`
      if (f.kind === 'currency' && (typeof f.symbol !== 'string' || !f.symbol.trim() || f.symbol.trim().length > 3)) {
        return `“${name}” is currency: give its symbol (£, $, €).`
      }
      if (f.kind !== 'currency' && f.symbol !== undefined) return `Only currency takes a symbol; “${name}” is ${f.kind}.`
    }
  }
  return 'ok'
}

export function checkValue(def: FieldDef, v: unknown, members?: string[]): 'ok' | string {
  const name = def.name.trim()
  switch (def.type) {
    case 'choice': {
      if (typeof v !== 'string') return `“${name}” must be one of its options.`
      const hit = def.options?.some((o) => o.id === v)
      if (!hit) return `“${name}” has no option “${v}”.`
      return 'ok'
    }
    case 'text':
      if (typeof v !== 'string') return `“${name}” must be text.`
      return 'ok'
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v)) return `“${name}” must be a number.`
      return 'ok'
    case 'date':
      if (typeof v !== 'string' || !isIsoDate(v)) return `“${name}” must be a date (YYYY-MM-DD).`
      return 'ok'
    case 'person':
      if (typeof v !== 'string' || !v.trim()) return `“${name}” must be a workspace member.`
      if (members && !members.includes(v)) return `“${name}” must be a workspace member.`
      return 'ok'
    case 'url':
      if (typeof v !== 'string' || !isUrl(v)) return `“${name}” must be a link starting http:// or https://.`
      return 'ok'
    case 'email':
      if (typeof v !== 'string' || !isEmail(v)) return `“${name}” must be an email address.`
      return 'ok'
    case 'checkbox':
      if (v !== true) return `“${name}” is ticked with true, or cleared with null.`
      return 'ok'
    default:
      return `“${name}” has an unknown type.`
  }
}

export function checkValues(defs: FieldDef[], values: Record<string, unknown>, members?: string[]): 'ok' | string {
  const byId = new Map(defs.map((d) => [d.id, d]))
  for (const [fieldId, v] of Object.entries(values)) {
    const def = byId.get(fieldId)
    if (!def) return 'No such field.'
    const r = checkValue(def, v, members)
    if (r !== 'ok') return r
  }
  return 'ok'
}

/** Validates only the keys present in `patch` (null means remove — not validated; false unticks a checkbox). */
export function checkFieldPatch(
  defs: FieldDef[],
  patch: Record<string, unknown>,
  members: string[],
): 'ok' | string {
  const byId = new Map(defs.map((d) => [d.id, d]))
  for (const [fieldId, v] of Object.entries(patch)) {
    if (v === null) continue
    const def = byId.get(fieldId)
    if (!def) return 'No such field.'
    if (v === false && def.type === 'checkbox') continue
    const r = checkValue(def, v, members)
    if (r !== 'ok') return r
  }
  return 'ok'
}

/** Issues whose stored values are invalid under `defs`, with those keys removed. */
export function pruneInvalidFieldValues(issues: Issue[], defs: FieldDef[], members: string[]): Issue[] {
  const byId = new Map(defs.map((d) => [d.id, d]))
  const out: Issue[] = []
  for (const row of issues) {
    const fields = { ...row.fields }
    let touched = false
    for (const [fieldId, v] of Object.entries(row.fields)) {
      const def = byId.get(fieldId)
      if (!def || checkValue(def, v, members) !== 'ok') {
        delete fields[fieldId]
        touched = true
      }
    }
    if (touched) out.push({ ...row, fields })
  }
  return out
}

/** Issues that had a value for fieldId, with that key removed. */
/** Undo for a deleted field, from the table as it was before the delete: the field back in its place with its id (so the
    pivots and views that name it work again), its column where it stood, width and all, and each live row's value. Built
    against the table as it is now, so changes made since are kept. Rows sharing a value are one write. */
export function fieldUndoOps(
  before: { fields: FieldDef[]; layout: TableLayout; issues: Issue[] },
  now: { fields: FieldDef[]; layout: TableLayout },
  fieldId: string,
): RoadmapOp[] {
  const def = before.fields.find((f) => f.id === fieldId), column = before.layout.columns.find((c) => c.id === fieldId)
  if (!def || now.fields.some((f) => f.id === fieldId)) return []
  const fields = [...now.fields], columns = now.layout.columns.filter((c) => c.id !== fieldId)
  fields.splice(Math.min(before.fields.indexOf(def), fields.length), 0, def)
  if (column) columns.splice(Math.min(before.layout.columns.indexOf(column), columns.length), 0, column)
  const byValue = new Map<string, { value: FieldValue; ids: string[] }>()
  for (const i of before.issues) {
    if (i.deletedAt !== null || !(fieldId in i.fields)) continue
    const value = i.fields[fieldId], key = JSON.stringify(value)
    const group = byValue.get(key) ?? byValue.set(key, { value, ids: [] }).get(key)
    group?.ids.push(i.id)
  }
  return [
    { op: 'roadmap', fields, layout: { ...now.layout, columns } },
    ...[...byValue.values()].map(({ value, ids }): RoadmapOp => ({ op: 'set', ids, props: { fields: { [fieldId]: value } } })),
  ]
}

export function stripField(issues: Issue[], fieldId: string): Issue[] {
  const out: Issue[] = []
  for (const i of issues) {
    if (!(fieldId in i.fields)) continue
    const fields = { ...i.fields }
    delete fields[fieldId]
    out.push({ ...i, fields })
  }
  return out
}

export function keyOf(r: Roadmap, i: Pick<Issue, 'number'>): string {
  return `${r.prefix}-${i.number}`
}

const PLURAL: Partial<Record<FieldDef['type'], [one: string, many: string]>> = {
  url: ['a link', 'links'],
  email: ['an email address', 'email addresses'],
  number: ['a number', 'numbers'],
}
const NOUN: Record<FieldDef['type'], string> = {
  choice: 'choices', text: 'text', number: 'numbers', date: 'dates', person: 'people', url: 'links', email: 'email addresses', checkbox: 'checkboxes',
}

/** One value under a new type, or undefined when it would not survive (research R4). */
function convertValue(from: FieldDef, to: FieldDef, v: FieldValue): FieldValue | undefined {
  const text = from.type === 'choice' ? from.options?.find((o) => o.id === v)?.name : from.type === 'checkbox' ? (v === true ? 'Yes' : undefined) : String(v)
  const textual = (t: FieldDef['type']) => t === 'text' || t === 'url' || t === 'email'
  if (to.type === 'text' && (textual(from.type) || from.type === 'number' || from.type === 'choice' || from.type === 'checkbox')) return text
  if ((to.type === 'url' || to.type === 'email') && textual(from.type)) return checkValue(to, v) === 'ok' ? v : undefined
  if (to.type === 'number' && from.type === 'text' && typeof v === 'string') {
    const n = Number(v.replace(/,/g, '').trim())
    return v.trim() && Number.isFinite(n) ? n : undefined
  }
  return undefined
}

/** Values of a field whose type changed, converted where nothing is lost; otherwise a refusal with the count. Rows
    with no value are untouched. Returns the rows that changed. */
export function convertField(issues: Issue[], from: FieldDef, to: FieldDef): { rows: Issue[] } | { refused: string } {
  const rows: Issue[] = []
  let bad = 0
  for (const i of issues) {
    if (!(from.id in i.fields)) continue
    const v = convertValue(from, to, i.fields[from.id])
    if (v === undefined) bad++
    else rows.push({ ...i, fields: { ...i.fields, [from.id]: v } })
  }
  if (!bad) return { rows }
  const name = to.name.trim()
  // A change that converts some values names what the rest are not; one that never converts says it can't.
  const textual = from.type === 'text' || from.type === 'url' || from.type === 'email'
  const w = (textual && (to.type === 'url' || to.type === 'email')) || (from.type === 'text' && to.type === 'number') ? PLURAL[to.type] : undefined
  if (w) {
    return bad === 1
      ? { refused: `1 value in ${name} is not ${w[0]}. Change it first, or keep the type.` }
      : { refused: `${bad} values in ${name} are not ${w[1]}. Change them first, or keep the type.` }
  }
  return { refused: `${bad} value${bad === 1 ? '' : 's'} in ${name} can't become ${NOUN[to.type]}. Clear ${bad === 1 ? 'it' : 'them'} first, or keep the type.` }
}
