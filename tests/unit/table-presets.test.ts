import { describe, expect, it } from 'vitest'
import { PRESETS, preset } from '../../src/engine/roadmaps/presets'
import { checkFieldDefs } from '../../src/engine/roadmaps/fields'
import { checkLayout } from '../../src/engine/roadmaps/builtins'

describe('presets (data-model.md Preset)', () => {
  it('lists Blank, Roadmap and Investor CRM in that order', () => {
    expect(PRESETS.map((p) => [p.id, p.label])).toEqual([
      ['blank', 'Blank'],
      ['roadmap', 'Roadmap'],
      ['investors', 'Investor CRM'],
    ])
  })

  it('Blank: no built-ins, no fields, "Name", keys hidden', () => {
    const p = preset('blank')
    expect(p.builtins).toEqual([])
    expect(p.fields).toEqual([])
    expect(p.layout).toEqual({ columns: [], title: 'Name', keys: false })
  })

  it('Roadmap: all six built-ins, no fields, "Title", keys shown', () => {
    const p = preset('roadmap')
    expect(p.builtins).toEqual(['status', 'assignee', 'start', 'due', 'sprint', 'subrows'])
    expect(p.fields).toEqual([])
    expect(p.layout.title).toBe('Title')
    expect(p.layout.keys).toBe(true)
    expect(p.layout.columns.map((c) => c.id)).toEqual(['assignee', 'start', 'due', 'sprint'])
  })

  it('Investor CRM: Stage, Cheque in pounds, Last contact, Owner, Website; "Name", keys hidden', () => {
    const p = preset('investors')
    expect(p.builtins).toEqual([])
    expect(p.fields.map((f) => [f.name, f.type])).toEqual([
      ['Stage', 'choice'],
      ['Cheque', 'number'],
      ['Last contact', 'date'],
      ['Owner', 'person'],
      ['Website', 'url'],
    ])
    expect(p.fields[0].options?.map((o) => o.name)).toEqual(['Intro', 'Pitched', 'DD', 'Term sheet', 'Committed', 'Passed'])
    expect(p.fields[1].format).toEqual({ kind: 'currency', symbol: '£' })
    expect(p.layout).toMatchObject({ title: 'Name', keys: false })
    expect(p.layout.columns.map((c) => c.id)).toEqual(p.fields.map((f) => f.id))
  })

  it.each(['blank', 'roadmap', 'investors'] as const)('%s passes the field and layout checks', (id) => {
    const p = preset(id)
    expect(checkFieldDefs(p.fields)).toBe('ok')
    expect(checkLayout(p.layout, p.builtins, p.fields)).toBe('ok')
  })

  it('hands out copies: changing one does not change the preset', () => {
    preset('investors').fields[0].name = 'Changed'
    expect(preset('investors').fields[0].name).toBe('Stage')
  })
})
