import { expect, it } from 'vitest'
import { TOOLS, mcpView } from '../../src/engine/tools'

// FR-033/SC-010: the table tools may not cost an agent more context than the roadmap tools did.
// 13,782 characters = the 14 tools of group `roadmaps` as MCP lists them, measured 2026-12-06; group `tables` since T024.
const BUDGET = 13_782
const GROUP = 'tables'

it(`tools in group ${GROUP} fit in ${BUDGET} characters`, () => {
  const tools = TOOLS.filter((t) => t.group === GROUP)
  expect(tools.length).toBeGreaterThan(0)
  const size = tools.reduce((n, t) => n + JSON.stringify(mcpView(t)).length, 0)
  expect(size).toBeLessThanOrEqual(BUDGET)
})
