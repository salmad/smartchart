import { describe, expect, it } from 'vitest'
import { guideTools } from '../../src/engine/tools/guide'
import { accountTools } from '../../src/engine/tools/account'
import { ctxFor } from './tool-ctx'
import { must } from './must'
import type { AnyTool } from '../../src/engine/tools/types'
import { FORMAT, docGuideText, guideText } from '../../src/engine/tools/guide-text'

describe('guideText', () => {
  it('carries the shared rules and the style, not the in-app parts', () => {
    const g = guideText('consulting')
    expect(g).toContain('Use every figure the user gave, exactly as given.')
    expect(g).toContain('action title')
    expect(g).toContain('Ask your user')
    expect(g).not.toContain('patch_slide')
    expect(g).not.toContain('Working slides')
    expect(g).not.toContain('suggested next steps')
  })
  it('pitch has its own style block', () => expect(guideText('pitch')).toContain('one-line topic title'))
})
const run = (tools: AnyTool[], name: string, input: unknown) => must(tools.find((t) => t.name === name), name).run(ctxFor(), input)

describe('guide and account tools', () => {
  it('whoami', async () => expect((await run(accountTools, 'whoami', {})).result).toEqual({ email: 'a@b.c', callsLeftToday: 1990, contract: '2026-10-01' }))
  it('list_templates offers every template, the big number and the quote included', async () => {
    const r = (await run(guideTools, 'list_templates', { style: 'consulting' })).result as { templates: { template: string }[]; next: string }
    expect(r.templates.map((t) => t.template)).toEqual(expect.arrayContaining(['number', 'quote']))
    expect(r.next).toContain('suggest_template')
  })
  it('get_template gives the card and a parsed example', async () => {
    const r = (await run(guideTools, 'get_template', { template: 'chart', style: 'pitch' })).result as { card: { template: string }; example: { template: string } }
    expect(r.card.template).toBe('chart')
    expect(r.example.template).toBe('chart')
  })
  it('the doc table card and guide give the doc limits, not the slide caps', async () => {
    const result = (await run(guideTools, 'get_template', { template: 'table', style: 'doc' })).result as { card: { fields: { table: { fields: Record<string, { items: { max: number } }> } } } }
    const card = JSON.stringify(result)
    for (const slide of ['at most 8', '6th column', 'Budget:', 'at most 40 characters', '20 rows']) expect(card).not.toContain(slide)
    expect(result.card.fields.table.fields.columns.items.max).toBe(12)
    expect(result.card.fields.table.fields.rows.items.max).toBeGreaterThanOrEqual(200)
    expect(card).toContain('scrolls')
    expect(docGuideText()).not.toContain('20 rows')
  })
  it('the doc table card offers only what a doc figure draws: no key, target, heat or side diagram', async () => {
    type Card = { card: { fields: Record<string, unknown> & { table: { fields: Record<string, unknown> & { columns: { of: { fields: Record<string, { desc: string }> } } } } } } }
    const { card } = (await run(guideTools, 'get_template', { template: 'table', style: 'doc' })).result as Card
    for (const k of ['diagram', 'diagramSide']) expect(card.fields).not.toHaveProperty(k)
    expect(card.fields.table.fields).not.toHaveProperty('key')
    const column = card.fields.table.fields.columns.of.fields
    for (const k of ['target', 'heat']) expect(column).not.toHaveProperty(k)
    expect(JSON.stringify(column)).not.toContain('key.')
    const caps = JSON.stringify((card as { capabilities?: unknown }).capabilities)
    for (const slide of ['`heat`', '"diagram"', 'a diagram']) expect(caps).not.toContain(slide)
  })
})

describe('FORMAT', () => {
  it('the doc guide carries the formatting line exactly once', () => expect(docGuideText().split(FORMAT).length - 1).toBe(1))
  it('names the table figure and the pill', () => {
    expect(FORMAT).toContain('table becomes a table figure')
    expect(FORMAT).toContain('pill')
  })
})
