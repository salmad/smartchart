import { describe, expect, it } from 'vitest'
import { softChecks } from '../../src/engine/agent/soft'
import { startersFor, starterSlide } from '../../src/engine/starters'
import type { Slide, Table } from '../../src/engine/types'

const chart = (title: string, extra: Record<string, unknown> = {}): Slide => ({ template: 'chart', title, chart: { categories: ['2024', '2025'], format: '£{v}m', series: [{ name: 'Rev', mark: 'bar', color: 'focus', values: [4, 9] }], ...extra } } as Slide)
const trend = (title: string, extra: Record<string, unknown> = {}): Slide => ({ template: 'chart', title, chart: { categories: ['2021', '2022', '2023', '2024', '2025'], format: '£{v}m', series: [{ name: 'Rev', mark: 'bar', color: 'focus', values: [2, 3, 4, 6, 9] }], ...extra } } as Slide)

describe('softer checks', () => {
  it('a title that claims a change, with no annotation, gets one suggestion; with one, none', () => {
    expect(softChecks(chart('Revenue more than doubled to £9m')).map((x) => x.id)).toEqual(['S2'])
    expect(softChecks(chart('Revenue more than doubled to £9m', { annotations: [{ type: 'difference', from: 0, to: 1 }] }))).toEqual([])
    expect(softChecks(chart('Revenue by year'))).toEqual([])
  })
  it('a multi-year bar chart with no annotation suggests CAGR', () => {
    expect(softChecks(trend('Revenue by year')).map((x) => x.id)).toEqual(['S4'])
    expect(softChecks(trend('Revenue by year', { annotations: [{ type: 'cagr', from: 0, to: 4 }] }))).toEqual([])
  })
  it('each chart in a pair slide gets soft checks', () => {
    const pair: Slide = {
      template: 'pair', title: 'Two markets',
      halves: [
        { caption: 'UK', chart: { categories: ['2021', '2022', '2023', '2024', '2025'], format: '£{v}m', series: [{ name: 'R', mark: 'bar', values: [2, 3, 4, 6, 9] }] } },
        { caption: 'US', chart: { categories: ['2021', '2022'], format: '£{v}m', series: [{ name: 'R', mark: 'bar', values: [4, 9] }] } },
      ],
    }
    expect(softChecks(pair).map((x) => x.id)).toEqual(['S4'])
    expect(softChecks(pair)[0].msg).toMatch(/^UK:/)
  })
  it('actuals beside a plan series suggests a target line', () => {
    const slide = { template: 'chart', title: 'Revenue by quarter', chart: { categories: ['Q1', 'Q2'], format: '£{v}m', series: [{ name: 'Actual', mark: 'bar', values: [10, 12] }, { name: 'Plan', mark: 'line', values: [9, 11] }] } } as Slide
    expect(softChecks(slide).map((x) => x.id)).toEqual(['S5'])
  })
  it('judgements in words suggest marks', () => {
    const table = { template: 'table', title: 'Acme leads', table: { columns: [{ label: '' }, { label: 'Fast' }, { label: 'Cheap' }], rows: [{ cells: ['Acme', 'Yes', 'High'] }, { cells: ['Bank', 'No', 'Low'] }] } } as Slide
    expect(softChecks(table).map((x) => x.id)).toEqual(['S3'])
  })
  it('a table scored in marks on up to 6 criteria, with no icons, suggests an icon on each criterion (spec 003, T064)', () => {
    const row = (name: string, a: string, b: string) => ({ cells: [name, a, b] })
    const marks = (n: number, extra: Partial<Table> = {}) => ({ template: 'table', title: 'Acme leads', table: { columns: [{ label: '' }, { label: 'Acme', focus: true }, { label: 'Bank' }], rows: Array.from({ length: n }, (_, i) => row(`Criterion ${i + 1}`, '✓', '✗')), ...extra } } as Slide)
    expect(softChecks(marks(4)).map((x) => x.id)).toEqual(['S6'])
    expect(softChecks(marks(4))[0].msg).toMatch(/row icons.*header icons/)
    // Seven criteria or more: too many to tell apart by symbol.
    expect(softChecks(marks(7))).toEqual([])
    // Icons already on the rows or the headers, or a table of figures: nothing to suggest.
    const iconRows = marks(4, { rows: Array.from({ length: 4 }, (_, i) => ({ cells: [{ value: `Criterion ${i + 1}`, icon: 'zap' }, '✓', '✗'] })) })
    expect(softChecks(iconRows)).toEqual([])
    const iconHeads = marks(4, { columns: [{ label: '' }, { label: 'Acme', icon: 'zap' }, { label: 'Bank', icon: 'wallet' }] })
    expect(softChecks(iconHeads)).toEqual([])
    const figures = { template: 'table', title: 'Acme leads', table: { columns: [{ label: '' }, { label: 'Acme' }, { label: 'Bank' }], rows: [row('Limit', '£250k', '£25k'), row('Fee', '£0', '£32')] } } as Slide
    expect(softChecks(figures)).toEqual([])
  })
  it('notes or a stacked chart already carry the change', () => {
    expect(softChecks({ ...chart('Revenue doubled'), notes: [{ title: 'Price' }, { title: 'Mix' }, { title: 'Churn' }] } as Slide)).toEqual([])
    expect(softChecks(chart('Revenue doubled', { stacking: 'stacked' }))).toEqual([])
  })
  it('two points joined by a semicolon in a table cell suggest bullets in that cell (spec 003, S7)', () => {
    const t = (cells: unknown[], n = 3) => ({ template: 'table', title: 'Each bank owns one angle', table: { columns: Array.from({ length: n }, (_, i) => ({ label: `C${i}` })), rows: [{ cells: ['Lloyds', ...cells] }, { cells: ['NatWest', 'Digital-first', 'Small tickets'] }] } } as Slide)
    const hit = softChecks(t(['Branches; loans bundled with accounts', 'Current-account SMEs']))
    expect(hit.map((x) => x.id)).toEqual(['S7'])
    expect(hit[0].msg).toMatch(/table\.rows\[0\]\.cells\[1\]/)
    expect(hit[0].msg).toMatch(/bullets/)
    // Already bullets, no semicolon, the label column, or too many parts or columns for bullets: nothing to suggest.
    expect(softChecks(t([{ value: 'Branches', bullets: ['Loans bundled with accounts'] }, 'SMEs']))).toEqual([])
    expect(softChecks(t(['Branches and bundled loans', 'SMEs']))).toEqual([])
    expect(softChecks({ ...t(['a', 'b']), table: { columns: [{ label: 'A' }, { label: 'B' }], rows: [{ cells: ['North; South', 'x'] }] } } as Slide)).toEqual([])
    expect(softChecks(t(['a; b; c; d', 'SMEs']))).toEqual([])
    expect(softChecks(t(['Branches; bundled loans', 'x', 'y', 'z'], 5))).toEqual([])
  })
  it('the gallery mostly passes: suggestions are the exception, not the rule', () => {
    const hits = (['consulting', 'pitch'] as const).flatMap((st) => startersFor(st).map((s) => softChecks(starterSlide(s, st)).length)).filter(Boolean).length
    expect(hits).toBe(0)
  })
})
