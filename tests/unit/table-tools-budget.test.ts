import { expect, it } from 'vitest'
import { TOOLS as SLIDE_AGENT } from '../../src/engine/agent/agent-prompt'
import { TOOLS, mcpView } from '../../src/engine/tools'

// FR-033/FR-034/SC-010: the table tools may not cost an agent more context than the roadmap tools did.
// 13,782 characters = the 14 tools of group `roadmaps` as MCP lists them, measured 2026-12-06 at e51b751; group `tables`
// since T024. Measured 2026-12-08 (T060), every table tool registered: 13 tools, 10,598 characters (23% less). The whole
// MCP tool list went from 46,761 to 43,242 characters.
const BUDGET = 13_782
const GROUP = 'tables'

it(`tools in group ${GROUP} fit in ${BUDGET} characters`, () => {
  const tools = TOOLS.filter((t) => t.group === GROUP)
  expect(tools.length).toBeGreaterThan(0)
  const size = tools.reduce((n, t) => n + JSON.stringify(mcpView(t)).length, 0)
  expect(size).toBeLessThanOrEqual(BUDGET)
})

// A slide or doc session carries no table detail outside the table tools themselves; it lives in get_guide("table").
// At e51b751, ten other tools named roadmaps or issues (move_page alone eleven times); none do now. ("issue" stays: a
// slide's issues are its write problems, not table rows.)
const TABLE_WORDS = /roadmap|pivot|recalculat|\bCRM\b/i

it('tools outside the table group carry no table words', () => {
  const leaks = TOOLS.filter((t) => t.group !== GROUP).flatMap((t) => { const m = JSON.stringify(mcpView(t)).match(TABLE_WORDS); return m ? [`${t.name}: ${m[0]}`] : [] })
  expect(leaks).toEqual([])
})

it('the in-app slide agent’s tools carry no table words', () => {
  expect(JSON.stringify(SLIDE_AGENT).match(TABLE_WORDS)?.[0]).toBeUndefined()
})
