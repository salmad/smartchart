/* Recalculate's merge and diff (contracts/linked-figure.md): what a pivot's result replaces in a linked figure, what the
   figure keeps, the marks it drops, and the changes it lists. (tasks.md T042) */
import { describe, expect, it } from 'vitest'
import { diffValues, mergeLinked, withoutFrom } from '../../src/engine/linked'
import type { PivotBody } from '../../src/engine/roadmaps/pivot'
import type { Chart, Table } from '../../src/engine/types'

const chartOf = (categories: string[], series: { name: string; values: number[] }[], format = '£{v}m'): PivotBody => ({
  focus: 'auto',
  chart: { kind: 'bars', categories, series: series.map((s) => ({ ...s, mark: 'auto' as const })), stacking: 'auto', format },
})

describe('mergeLinked: chart', () => {
  const old = {
    caption: 'The pipeline by stage',
    notes: [{ title: 'Diligence leads', text: 'Two funds in DD', point: { series: 0, index: 2 } }, { title: 'Seed is thin', point: { series: 0, index: 0 } }],
    source: 'CRM',
    chart: {
      kind: 'bars', stacking: 'stacked', categories: ['Seed', 'Pitched', 'DD'], format: '£{v}m',
      series: [{ name: 'Ann Lee', values: [1, 2, 3], mark: 'line', color: 'focus', dashed: true }, { name: 'Bob Roy', values: [1, 1, 1], mark: 'auto', area: true }],
      highlight: { series: 0, index: 2 },
      annotations: [{ type: 'cagr', from: 0, to: 2, series: 0 }, { type: 'difference', from: 1, to: 2, series: 1 }, { type: 'target', value: 4, label: 'Goal' }],
    } as Chart,
  }

  it('replaces categories, series names and values, and format; keeps stacking, series looks by name, and the furniture', () => {
    const fresh = chartOf(['Pitched', 'DD', 'Term sheet'], [{ name: 'Bob Roy', values: [2, 2, 2] }, { name: 'Ann Lee', values: [3, 4, 5] }], '£{v}k')
    const { body, dropped } = mergeLinked(old, 'chart', fresh)
    expect(body.caption).toBe('The pipeline by stage')
    expect(body.source).toBe('CRM')
    // The figure's own focus stays: the pivot's "auto" is for a new figure only.
    expect(body).not.toHaveProperty('focus')
    expect(body.chart).toMatchObject({ kind: 'bars', stacking: 'stacked', categories: ['Pitched', 'DD', 'Term sheet'], format: '£{v}k' })
    expect(body.chart?.series).toEqual([
      { name: 'Bob Roy', values: [2, 2, 2], mark: 'auto', area: true },
      { name: 'Ann Lee', values: [3, 4, 5], mark: 'line', color: 'focus', dashed: true },
    ])
    // The highlight and annotations follow their category and series to their new places.
    expect(body.chart?.highlight).toEqual({ series: 1, index: 1 })
    expect(body.chart?.annotations).toEqual([{ type: 'difference', from: 0, to: 1, series: 0 }, { type: 'target', value: 4, label: 'Goal' }])
    // Seed is gone: the CAGR from it is dropped, and the second note keeps its words but loses its point.
    expect(body.notes).toEqual([{ title: 'Diligence leads', text: 'Two funds in DD', point: { series: 1, index: 1 } }, { title: 'Seed is thin' }])
    expect(dropped).toEqual(['the annotation from Seed to DD', 'the point of the note “Seed is thin” on Seed'])
  })

  it('takes the pivot stacking when the figure had auto; drops a highlight whose series is gone', () => {
    const fresh = chartOf(['Seed', 'Pitched', 'DD'], [{ name: 'Bob Roy', values: [1, 1, 1] }])
    const { body, dropped } = mergeLinked({ ...old, notes: undefined, chart: { ...old.chart, stacking: 'auto', annotations: [] } }, 'chart', fresh)
    expect(body.chart?.stacking).toBe('auto')
    expect(body.chart?.highlight).toBeUndefined()
    expect(dropped).toEqual(['the highlight on DD'])
  })
})

describe('mergeLinked: table', () => {
  const old = {
    caption: 'Cheques by stage',
    table: {
      columns: [{ label: 'Stage', bold: true }, { label: 'Cheque', bars: true, align: 'right' }],
      rows: [{ cells: ['Seed', '£1m'], focus: true }, { cells: ['DD', '£2m'], style: 'muted' }, { cells: ['Total', '£3m'], style: 'total' }],
      key: { focus: 'Largest stage' },
    } as Table,
  }

  it('replaces labels and cells; keeps column looks by label, row focus and style by first cell, the key and the caption', () => {
    const fresh: PivotBody = { focus: 'auto', table: { columns: [{ label: 'Stage' }, { label: 'Cheque' }], rows: [{ cells: ['DD', '£4m'] }, { cells: ['Term sheet', '£1m'] }, { cells: ['Total', '£5m'], style: 'total' }] } }
    const { body, dropped } = mergeLinked(old, 'table', fresh)
    expect(body.caption).toBe('Cheques by stage')
    expect(body.table).toEqual({
      columns: [{ label: 'Stage', bold: true }, { label: 'Cheque', bars: true, align: 'right' }],
      rows: [{ cells: ['DD', '£4m'], style: 'muted' }, { cells: ['Term sheet', '£1m'] }, { cells: ['Total', '£5m'], style: 'total' }],
      key: { focus: 'Largest stage' },
    })
    expect(dropped).toEqual(['the focus on Seed'])
    // The focus is the maker's once the table has one: a Recalculate never asks for it again.
    expect(body).not.toHaveProperty('focus')
  })

  it('drops the looks of a column that is gone', () => {
    const fresh: PivotBody = { focus: 'auto', table: { columns: [{ label: 'Stage' }, { label: 'Count' }], rows: [{ cells: ['DD', '2'] }, { cells: ['Total', '2'], style: 'total' }] } }
    const { body, dropped } = mergeLinked({ table: { ...old.table, rows: [] } }, 'table', fresh)
    expect(body.table?.columns).toEqual([{ label: 'Stage', bold: true }, { label: 'Count' }])
    expect(dropped).toEqual(['the bars on the Cheque column'])
  })
})

describe('mergeLinked: number', () => {
  it('replaces the value only', () => {
    const { body, dropped } = mergeLinked({ number: { value: '£7.5m', caption: 'Pipeline in November', tone: 'focus' as const }, takeaway: 'Up' }, 'number', { number: { value: '£8.8m', caption: 'Pipeline by stage' } })
    expect(body).toEqual({ number: { value: '£8.8m', caption: 'Pipeline in November', tone: 'focus' }, takeaway: 'Up' })
    expect(dropped).toEqual([])
  })
})

describe('diffValues', () => {
  it('chart: each category (and series, with a split) old → new, formatted with each side’s own format', () => {
    const a = chartOf(['Seed', 'DD'], [{ name: 'Cheque', values: [0.5, 2] }])
    const b = chartOf(['DD', 'Term sheet'], [{ name: 'Cheque', values: [2000, 750] }], '£{v}k')
    expect(diffValues(a, b, 'chart')).toEqual({ changed: [{ label: 'Term sheet', from: 'none', to: '£750k' }, { label: 'Seed', from: '£0.5m', to: 'none' }], more: 0 })
    const s1 = chartOf(['DD'], [{ name: 'Ann', values: [1] }, { name: 'Bob', values: [2] }])
    const s2 = chartOf(['DD'], [{ name: 'Ann', values: [1] }, { name: 'Bob', values: [3] }])
    expect(diffValues(s1, s2, 'chart').changed).toEqual([{ label: 'DD · Bob', from: '£2m', to: '£3m' }])
  })

  it('table: by row and column label; number: by its caption', () => {
    const t = (cells: string[][]): PivotBody => ({ focus: 'auto', table: { columns: [{ label: 'Stage' }, { label: 'Cheque' }], rows: cells.map((c) => ({ cells: c })) } })
    expect(diffValues(t([['DD', '£2m'], ['Total', '£2m']]), t([['DD', '£3m'], ['Total', '£3m']]), 'table').changed).toEqual([
      { label: 'DD · Cheque', from: '£2m', to: '£3m' },
      { label: 'Total · Cheque', from: '£2m', to: '£3m' },
    ])
    expect(diffValues({ number: { value: '£7.5m', caption: 'Pipeline' } }, { number: { value: '£8.8m', caption: 'Pipeline' } }, 'number').changed).toEqual([{ label: 'Pipeline', from: '£7.5m', to: '£8.8m' }])
  })

  it('lists at most 12, and counts the rest; identical data gives none', () => {
    const cats = Array.from({ length: 15 }, (_, i) => `M${i + 1}`)
    const a = chartOf(cats, [{ name: 'Cheque', values: cats.map(() => 1) }]), b = chartOf(cats, [{ name: 'Cheque', values: cats.map(() => 2) }])
    const d = diffValues(a, b, 'chart')
    expect(d.changed).toHaveLength(12)
    expect(d.more).toBe(3)
    expect(diffValues(a, a, 'chart')).toEqual({ changed: [], more: 0 })
  })
})

describe('withoutFrom', () => {
  it('is the body the renderer and the checks read', () => {
    const from = { table: 'rm_1', pivot: 'pv_1', form: 'number' as const, at: '2026-12-01T00:00:00.000Z', changed: [{ label: 'Pipeline', from: '£3.0m', to: '£4.5m' }] }
    expect(withoutFrom({ from, number: { value: '£4.5m', caption: 'Pipeline' } })).toEqual({ number: { value: '£4.5m', caption: 'Pipeline' } })
  })
})
