import { describe, expect, it } from 'vitest'
import { numberText, unitFor } from '../../src/engine/roadmaps/format'
import { numbersIn } from '../../src/engine/agent/checks'
import type { NumberFormat } from '../../src/engine/roadmaps/types'

const GBP: NumberFormat = { kind: 'currency', symbol: '£' }

describe('numberText: one formatter for cells, pivots and figures', () => {
  it('currency is compact', () => {
    expect(numberText(GBP, 1_500_000)).toBe('£1.5m')
    expect(numberText(GBP, 500_000)).toBe('£500k')
    expect(numberText(GBP, 2_000_000)).toBe('£2m')
    expect(numberText(GBP, 3_200_000_000)).toBe('£3.2bn')
    expect(numberText(GBP, 750)).toBe('£750')
    expect(numberText({ kind: 'currency', symbol: '$' }, -1_200_000)).toBe('−$1.2m')
  })

  it('percent stores the fraction', () => {
    expect(numberText({ kind: 'percent' }, 0.25)).toBe('25%')
    expect(numberText({ kind: 'percent' }, 0.125)).toBe('12.5%')
    expect(numberText({ kind: 'percent' }, 0.07)).toBe('7%')
  })

  it('plain and unformatted numbers group thousands', () => {
    expect(numberText({ kind: 'plain' }, 1200)).toBe('1,200')
    expect(numberText(undefined, 1200)).toBe('1,200')
    expect(numberText(undefined, 3.25)).toBe('3.25')
  })
})

describe('unitFor: one unit for a whole column or series', () => {
  it('takes the unit of the largest value', () => {
    expect(unitFor([250_000, 2_000_000], GBP)).toEqual({ format: '£{v}m', scale: 1e6 })
    expect(unitFor([250_000, 500_000], GBP)).toEqual({ format: '£{v}k', scale: 1e3 })
    expect(unitFor([400], GBP)).toEqual({ format: '£{v}', scale: 1 })
  })

  it('percent and plain', () => {
    expect(unitFor([0.25], { kind: 'percent' })).toEqual({ format: '{v}%', scale: 0.01 })
    expect(unitFor([12, 1200], undefined)).toEqual({ format: '{v}', scale: 1 })
  })

  it('a cell can take its column unit', () => {
    const unit = unitFor([250_000, 2_000_000], GBP)
    expect(numberText(GBP, 1_500_000, unit)).toBe('£1.5m')
  })
})

describe("what it writes reads back through R11's numbersIn", () => {
  it.each([
    [GBP, 1_500_000, 1.5],
    [GBP, 500_000, 500],
    [{ kind: 'percent' } as NumberFormat, 0.25, 25],
    [{ kind: 'plain' } as NumberFormat, 1200, 1200],
  ])('%o %d', (format, value, read) => {
    expect(numbersIn(numberText(format, value))).toEqual([read])
  })
})
