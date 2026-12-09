import { describe, expect, it } from 'vitest'
import { INSTRUCTIONS } from '../../src/engine/tools/instructions'
import { docGuideText, guideText, tableGuideText } from '../../src/engine/tools/guide-text'
import { describe as card, MENU, OFFERED } from '../../src/engine/slides/schema'
import { exampleFor } from '../../src/engine/agent/prompts'

const tokens = (s: string) => Math.ceil(s.length / 4)
const list = JSON.stringify({ templates: OFFERED.map((id) => ({ template: id, summary: MENU[id].summary, use: MENU[id].use })), next: 'get_template for the one you pick; suggest_template to have Occam choose from the content.' })

describe('context budgets (tokens ≈ chars / 4)', () => {
  // A router only: each kind's steps live in its get_guide. Some clients cut instructions past 2,000 characters.
  it('instructions under 2,000 characters', () => expect(INSTRUCTIONS.length).toBeLessThan(2000))
  it('get_guide doc ≤ 1250', () => expect(tokens(docGuideText())).toBeLessThanOrEqual(1250))
  // 501 for the roadmap guide on 2026-12-06; the table guide (2026-12-06, T022) also holds the value formats, row
  // actions and field rules that moved out of the tool descriptions, which shrank by more than this grew.
  // 957 on 2026-12-06 (T041): the Pivots section (write_pivot's shape and rules) stays here, not in the tool descriptions.
  // 1097 on 2026-12-08 (T058, T059): the Linked figures section (recalculate, L1–L3, unlink) lives here by FR-033; the guide is
  // read on demand, so it adds nothing to a session's starting context (FR-034).
  it('get_guide table ≤ 1100', () => expect(tokens(tableGuideText())).toBeLessThanOrEqual(1100))
  // 2000, plus about 260 for the slide steps that moved here from the instructions, plus about 45 on 2026-12-09 (spec 003,
  // T032) for the add_alternatives line: "another version of slide X" must never become change_template; plus about 12
  // on 2026-12-09 (T061, FR-017) for adding suggest_template's close-call runner-up.
  it.each(['consulting', 'pitch'] as const)('get_guide %s ≤ 2320', (s) => expect(tokens(guideText(s))).toBeLessThanOrEqual(2320))
  // 660 for fifteen templates (450 for ten, 400 for seven): about 44 tokens each.
  it('list_templates ≤ 660', () => expect(tokens(list)).toBeLessThanOrEqual(660))
  for (const s of ['consulting', 'pitch'] as const) for (const t of OFFERED) {
    // Cards with capability guidance may add ~600 tokens (spec 2026-10-03 §2).
    const cap = MENU[t].capabilities?.length ? 3600 : 3000
    it(`${t} card (${s}) ≤ ${cap}`, () => expect(tokens(JSON.stringify(card(t, s)))).toBeLessThanOrEqual(cap))
    it(`${t} example (${s}) ≤ 1000`, () => expect(tokens(exampleFor(t, s))).toBeLessThanOrEqual(1000))
  }
})
