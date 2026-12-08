import { describe, expect, it } from 'vitest'
import { decide, type Done, type Facts } from '../../api/_lib/emails/series'
import { renderEmail } from '../../api/_lib/emails/templates'

const day = (n: number) => new Date(Date.UTC(2026, 10, 7 + n, 9))
const start = new Date('2026-11-07T00:00:00Z')
const fresh: Facts = { connected: false, templates: 0, docs: 0, pivots: false, linked: false }
const sent = (slot: number, d: number): Done => ({ slot, at: day(d), sent: true })

describe('engagement email series', () => {
  it('sends the welcome on day 0', () => {
    expect(decide(start, day(0), [], fresh)).toEqual({ kind: 'send', slot: 1, key: '1-connect', skipped: [] })
  })

  it('waits for the next slot, and never sends twice within two days', () => {
    expect(decide(start, day(1), [sent(1, 0)], fresh)).toEqual({ kind: 'wait', skipped: [] })
    expect(decide(start, day(2), [sent(1, 0)], fresh)).toMatchObject({ kind: 'send', key: '2-line' })
    // A late first send pushes the next one back rather than doubling up.
    expect(decide(start, day(3), [sent(1, 2)], fresh)).toEqual({ kind: 'wait', skipped: [] })
  })

  it('skips what the maker has already done, and moves the next email up', () => {
    const connected = { ...fresh, connected: true }
    // Ahead of the series: connected on day 0, so the titles guide comes now instead of the setup email.
    expect(decide(start, day(0), [], connected)).toEqual({ kind: 'send', slot: 2, key: '2-line', skipped: [1] })
    expect(decide(start, day(6), [sent(1, 0), sent(2, 2), sent(3, 4)], connected)).toMatchObject({ key: '4b-so-what' })
    expect(decide(start, day(4), [sent(1, 0), sent(2, 2)], { ...fresh, templates: 3 })).toEqual({ kind: 'send', slot: 4, key: '4-connect-again', skipped: [3] })
    expect(decide(start, day(11), [1, 2, 3, 4, 5].map((s) => sent(s, (s - 1) * 2)), { ...fresh, docs: 1 })).toEqual({ kind: 'send', slot: 7, key: '7-partner', skipped: [6] })
  })

  it('waits for a maker whose start day is still ahead', () => {
    expect(decide(new Date('2026-11-09T00:00:00Z'), day(0), [], fresh)).toEqual({ kind: 'wait', skipped: [] })
  })

  it('catches up one email at a time after a missed run', () => {
    expect(decide(start, day(5), [], fresh)).toMatchObject({ kind: 'send', slot: 1 })
  })

  it('is done after the last slot', () => {
    expect(decide(start, day(30), [1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) => sent(s, s * 2)), fresh)).toEqual({ kind: 'done' })
  })

  it('makers who finished the first seven get tables three days after their last email, then linked figures', () => {
    const seven = [1, 2, 3, 4, 5, 6, 7].map((s) => sent(s, s * 2))
    expect(decide(start, day(16), seven, fresh)).toEqual({ kind: 'wait', skipped: [] })
    expect(decide(start, day(17), seven, fresh)).toEqual({ kind: 'send', slot: 8, key: '8-tables', skipped: [] })
    expect(decide(start, day(20), [...seven, sent(8, 17)], fresh)).toEqual({ kind: 'send', slot: 9, key: '9-linked', skipped: [] })
  })

  it('skips tables for a maker with a pivot, and linked figures for one who has linked one', () => {
    const seven = [1, 2, 3, 4, 5, 6, 7].map((s) => sent(s, s * 2))
    expect(decide(start, day(17), seven, { ...fresh, pivots: true })).toEqual({ kind: 'send', slot: 9, key: '9-linked', skipped: [8] })
    expect(decide(start, day(17), seven, { ...fresh, pivots: true, linked: true })).toEqual({ kind: 'wait', skipped: [8, 9] })
  })
})

describe('engagement email templates', () => {
  const vars = { first: 'Ada', existing: false, deck: null, unsubscribeUrl: 'https://www.occamslides.com/api/unsubscribe?t=x', ref: 'ref1' }

  it('sends every site link through its /em/ entry path, for analytics', () => {
    const { html } = renderEmail('1-connect', vars)
    const links = [...html.matchAll(/href="(https:\/\/www\.occamslides\.com[^"]*)"/g)].map((m) => m[1]).filter((l) => !l.includes('/api/'))
    expect(links.length).toBeGreaterThan(0)
    for (const l of links) expect(l).toMatch(/^https:\/\/www\.occamslides\.com\/em\/1-connect\/.*(?:&amp;|[?&])r=ref1/)
  })

  it('greets returning makers differently on day 0 and carries unsubscribe', () => {
    expect(renderEmail('1-connect', { ...vars, existing: true }).text).toContain('You can now use Occam from Claude')
    expect(renderEmail('7-partner', vars).html).toContain('api/unsubscribe?t=x')
  })

  it('tables and linked figures: their own images, a site link through /em/, and the maker’s deck when there is one', () => {
    const tables = renderEmail('8-tables', vars)
    expect(tables.html).toContain('/email/table-crm.jpg')
    expect(tables.html).toContain('https://www.occamslides.com/em/8-tables/?new=roadmap&amp;r=ref1')
    const linked = renderEmail('9-linked', { ...vars, deck: { id: 'd1', name: 'Board deck' } })
    expect(linked.html).toContain('/email/linked-slide.jpg')
    expect(linked.text).toContain('Recalculate the figures in Board deck.')
    expect(linked.html).toContain('/em/9-linked/d/d1')
    expect(renderEmail('9-linked', vars).text).toContain('Open Occam')
  })
})
