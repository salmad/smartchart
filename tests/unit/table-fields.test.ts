import { describe, expect, it } from 'vitest'
import { checkFieldDefs, checkValue } from '../../src/engine/roadmaps/fields'
import { applyOp, type OpResult } from '../../src/engine/roadmaps/ops'
import type { FieldDef, RoadmapState } from '../../src/engine/roadmaps/types'
import { tableRows, DEFAULT_VIEW } from '../../src/engine/roadmaps/view'
import { ctx, issue, state } from './roadmap-builders'
import { INVESTOR_FIELDS, INVESTORS_STATE } from '../fixtures/tables'

const ok = (r: OpResult): RoadmapState => {
  if ('refused' in r) throw new Error(r.refused)
  return r.state
}
const refused = (r: OpResult): string => ('refused' in r ? r.refused : '')

const url: FieldDef = { id: 'f_url', name: 'Website', type: 'url' }
const email: FieldDef = { id: 'f_mail', name: 'Email', type: 'email' }
const box: FieldDef = { id: 'f_box', name: 'Warm intro', type: 'checkbox' }

describe('url, email and checkbox values', () => {
  it('a link is http or https', () => {
    expect(checkValue(url, 'https://northwind.example.com')).toBe('ok')
    expect(checkValue(url, 'http://a.co/x?y=1')).toBe('ok')
    expect(checkValue(url, 'northwind.com')).toMatch(/Website/)
    expect(checkValue(url, 'ftp://a.co')).toMatch(/link/)
    expect(checkValue(url, 'https://a b.co')).toMatch(/link/)
  })

  it('an email has one @ with a dot after it', () => {
    expect(checkValue(email, 'ann@northwind.vc')).toBe('ok')
    expect(checkValue(email, 'ann@northwind')).toMatch(/Email/)
    expect(checkValue(email, 'ann@@northwind.vc')).toMatch(/email/)
    expect(checkValue(email, 'northwind.vc')).toMatch(/email/)
  })

  it('a checkbox stores true; anything else is refused', () => {
    expect(checkValue(box, true)).toBe('ok')
    expect(checkValue(box, 'yes')).toMatch(/Warm intro/)
    expect(checkValue(box, 1)).toMatch(/Warm intro/)
  })

  it('unticking clears the value: absent is unticked', () => {
    const s0 = state({ fields: [box] }, [issue({ id: 'a', fields: { f_box: true } })])
    const s1 = ok(applyOp(s0, { op: 'set', ids: ['a'], props: { fields: { f_box: false } } }, ctx))
    expect('f_box' in s1.issues[0].fields).toBe(false)
    const s2 = ok(applyOp(s1, { op: 'set', ids: ['a'], props: { fields: { f_box: true } } }, ctx))
    expect(s2.issues[0].fields.f_box).toBe(true)
  })
})

describe('number formats', () => {
  it('a number field takes plain, currency with a symbol, or percent', () => {
    expect(checkFieldDefs([{ id: 'a', name: 'Cheque', type: 'number', format: { kind: 'currency', symbol: '£' } }])).toBe('ok')
    expect(checkFieldDefs([{ id: 'a', name: 'Share', type: 'number', format: { kind: 'percent' } }])).toBe('ok')
    expect(checkFieldDefs([{ id: 'a', name: 'Seats', type: 'number', format: { kind: 'plain' } }])).toBe('ok')
  })

  it('currency needs a symbol', () => {
    expect(checkFieldDefs([{ id: 'a', name: 'Cheque', type: 'number', format: { kind: 'currency' } }])).toMatch(/Cheque.*symbol/)
  })

  it('only number fields have a format', () => {
    expect(checkFieldDefs([{ id: 'a', name: 'Stage', type: 'text', format: { kind: 'plain' } }])).toMatch(/Only number/)
  })

  it('an unknown format is refused', () => {
    const bad = { id: 'a', name: 'Cheque', type: 'number', format: { kind: 'money' } } as unknown as FieldDef
    expect(checkFieldDefs([bad])).toMatch(/plain, currency or percent/)
  })
})

describe('changing a field type converts the values or refuses with the count', () => {
  const withType = (s: RoadmapState, id: string, type: FieldDef['type']): FieldDef[] =>
    s.roadmap.fields.map((f) => (f.id === id ? { id: f.id, name: f.name, type } : f))

  it('a link column becomes text and back, every value kept', () => {
    const asText = ok(applyOp(INVESTORS_STATE, { op: 'roadmap', fields: withType(INVESTORS_STATE, 'fld_site', 'text') }, ctx))
    expect(asText.issues[0].fields.fld_site).toBe(INVESTORS_STATE.issues[0].fields.fld_site)
    const back = ok(applyOp(asText, { op: 'roadmap', fields: withType(asText, 'fld_site', 'url') }, ctx))
    expect(back.issues.every((i) => typeof i.fields.fld_site === 'string')).toBe(true)
  })

  it('text that is not all links is refused with the count, and nothing changes', () => {
    const s0 = state({ fields: [{ id: 'f', name: 'Website', type: 'text' }] }, [
      issue({ id: 'a', fields: { f: 'https://a.co' } }),
      issue({ id: 'b', fields: { f: 'a.co' } }),
      issue({ id: 'c', fields: { f: 'see notes' } }),
    ])
    const r = applyOp(s0, { op: 'roadmap', fields: [{ id: 'f', name: 'Website', type: 'url' }] }, ctx)
    expect(refused(r)).toBe('2 values in Website are not links. Change them first, or keep the type.')
  })

  it('numbers become text, and text that all parses becomes numbers', () => {
    const asText = ok(applyOp(INVESTORS_STATE, { op: 'roadmap', fields: withType(INVESTORS_STATE, 'fld_cheque', 'text') }, ctx))
    expect(asText.issues[0].fields.fld_cheque).toBe('250000')
    const back = ok(applyOp(asText, { op: 'roadmap', fields: withType(asText, 'fld_cheque', 'number') }, ctx))
    expect(back.issues[0].fields.fld_cheque).toBe(250000)
  })

  it('text that does not parse as a number is refused', () => {
    const s0 = state({ fields: [{ id: 'f', name: 'Seats', type: 'text' }] }, [issue({ id: 'a', fields: { f: 'twelve' } })])
    expect(refused(applyOp(s0, { op: 'roadmap', fields: [{ id: 'f', name: 'Seats', type: 'number' }] }, ctx))).toBe(
      '1 value in Seats is not a number. Change it first, or keep the type.',
    )
  })

  it('a choice becomes its option name as text', () => {
    const asText = ok(applyOp(INVESTORS_STATE, { op: 'roadmap', fields: withType(INVESTORS_STATE, 'fld_stage', 'text') }, ctx))
    expect(asText.issues[0].fields.fld_stage).toBe('Intro')
  })

  it('a ticked checkbox becomes "Yes" as text', () => {
    const s0 = state({ fields: [box] }, [issue({ id: 'a', fields: { f_box: true } }), issue({ id: 'b' })])
    const s1 = ok(applyOp(s0, { op: 'roadmap', fields: [{ id: 'f_box', name: 'Warm intro', type: 'text' }] }, ctx))
    expect(s1.issues[0].fields.f_box).toBe('Yes')
    expect('f_box' in s1.issues[1].fields).toBe(false)
  })

  it('any other change with values is refused with the count; with no values it goes through', () => {
    expect(refused(applyOp(INVESTORS_STATE, { op: 'roadmap', fields: withType(INVESTORS_STATE, 'fld_contact', 'number') }, ctx))).toBe(
      "12 values in Last contact can't become numbers. Clear them first, or keep the type.",
    )
    const empty = { ...INVESTORS_STATE, issues: INVESTORS_STATE.issues.map((i) => ({ ...i, fields: {} })) }
    expect(ok(applyOp(empty, { op: 'roadmap', fields: withType(empty, 'fld_contact', 'number') }, ctx)).roadmap.fields[2].type).toBe('number')
  })
})

describe('checkbox filters and grouping are presence', () => {
  const s = state({ fields: [box] }, [
    issue({ id: 'a', sortKey: 'a', fields: { f_box: true } }),
    issue({ id: 'b', sortKey: 'b' }),
  ])
  const today = '2026-12-06'

  it('is ticked / is not ticked', () => {
    const ticked = tableRows(s, { ...DEFAULT_VIEW, chips: [{ on: 'field', field: 'f_box', is: true, values: ['true'] }] }, today)
    expect(ticked.map((r) => (r.kind === 'issue' ? r.issue.id : r.key))).toEqual(['a'])
    const unticked = tableRows(s, { ...DEFAULT_VIEW, chips: [{ on: 'field', field: 'f_box', is: true, values: [null] }] }, today)
    expect(unticked.map((r) => (r.kind === 'issue' ? r.issue.id : r.key))).toEqual(['b'])
  })

  it('groups read the field name and "No …"', () => {
    const rows = tableRows(s, { ...DEFAULT_VIEW, groupBy: [{ on: 'field', field: 'f_box' }] }, today)
    expect(rows.filter((r) => r.kind === 'group').map((r) => (r.kind === 'group' ? r.label : ''))).toEqual(['Warm intro', 'No warm intro'])
  })
})

describe('the investor fixture uses the new types', () => {
  it('Website is a link and Cheque is pounds', () => {
    expect(INVESTOR_FIELDS.find((f) => f.id === 'fld_site')?.type).toBe('url')
    expect(INVESTOR_FIELDS.find((f) => f.id === 'fld_cheque')?.format).toEqual({ kind: 'currency', symbol: '£' })
    expect(checkFieldDefs(INVESTOR_FIELDS)).toBe('ok')
  })
})
