/* How a number field reads, in a cell, a pivot and a linked figure alike (research R5). Built on the chart's `fmt`, so
   "£1.5m" in a table cell is the same string a chart labels and R11's `numbersIn` reads back. */
import { fmt } from '../components/charts/chart-math.js'
import type { NumberFormat } from './types.js'

/** A chart format template and the factor values are divided by to fill it: "£{v}m" and 1e6. */
export interface NumberUnit {
  format: string
  scale: number
}

const MINUS = '−'
const round1 = (v: number) => Math.round(v * 10) / 10

const COMPACT: [scale: number, suffix: string][] = [
  [1e9, 'bn'],
  [1e6, 'm'],
  [1e3, 'k'],
]

/** One unit for a column or a series, from its largest value: a currency column of £250k–£2m reads in millions. */
export function unitFor(values: readonly number[], format: NumberFormat | undefined): NumberUnit {
  if (format?.kind === 'percent') return { format: '{v}%', scale: 0.01 }
  if (format?.kind !== 'currency') return { format: '{v}', scale: 1 }
  const top = Math.max(0, ...values.filter(Number.isFinite).map(Math.abs))
  const [scale, suffix] = COMPACT.find(([s]) => top >= s) ?? [1, '']
  return { format: `${format.symbol ?? ''}{v}${suffix}`, scale }
}

/** A value as the table shows it. `unit` is the column's when the cell should match its neighbours; otherwise the
    value's own. Plain numbers group thousands ("1,200") and keep up to two decimals. */
export function numberText(format: NumberFormat | undefined, value: number, unit?: NumberUnit): string {
  if (!Number.isFinite(value)) return ''
  if (format?.kind === 'currency' || format?.kind === 'percent') {
    const u = unit ?? unitFor([value], format)
    return fmt(u.format, round1(value / u.scale))
  }
  const text = Math.abs(value).toLocaleString('en-GB', { maximumFractionDigits: 2 })
  return value < 0 ? MINUS + text : text
}
