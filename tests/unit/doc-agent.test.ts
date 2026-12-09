import { expect, test, vi } from 'vitest'
import type { ChatMessage } from '../../src/engine/agent/llm'

const steps: ChatMessage[] = [
  { role: 'assistant', content: '', tool_calls: [
    { id: 'a', type: 'function', function: { name: 'get_template', arguments: JSON.stringify({ template: 'table', style: 'doc' }) } },
    { id: 'b', type: 'function', function: { name: 'get_doc', arguments: '{}' } },
  ] },
  { role: 'assistant', content: 'Done.' },
]
vi.mock('../../src/engine/agent/llm', () => ({ agentStep: vi.fn(async () => ({ message: steps.shift(), ms: 1 })) }))

test('the open doc id goes only to tools that take a docId', async () => {
  const { runDocTurn } = await import('../../src/engine/agent/doc-agent')
  const calls: [string, Record<string, unknown>][] = []
  await runDocTurn({ text: 'Add a table', docId: 'doc_1', history: [], runTool: async (name, input) => { calls.push([name, input]); return {} } })
  expect(calls).toEqual([
    ['get_template', { template: 'table', style: 'doc' }],
    ['get_doc', { docId: 'doc_1' }],
  ])
})

test('a fix turn (from the Checks panel) writes directly with the normal tools, and may add alternatives (FR-020)', async () => {
  const llm = await import('../../src/engine/agent/llm')
  steps.push(
    { role: 'assistant', content: '', tool_calls: [
      { id: 'c', type: 'function', function: { name: 'write_doc_text', arguments: JSON.stringify({ blockId: 'x', markdown: 'y' }) } },
      { id: 'd', type: 'function', function: { name: 'propose_block', arguments: JSON.stringify({ blockIds: ['x'], mode: 'replace', markdown: 'y', label: 'l', why: 'w' }) } },
    ] },
    { role: 'assistant', content: 'Fixed it.' },
  )
  const { runDocTurn } = await import('../../src/engine/agent/doc-agent')
  const calls: string[] = []
  const r = await runDocTurn({ text: 'Fix it', docId: 'doc_1', history: [], mode: 'fix', runTool: async (name) => { calls.push(name); return {} } })
  const args = vi.mocked(llm.agentStep).mock.calls.at(-1)?.[0]
  const offered = ((args?.tools ?? []) as { function: { name: string } }[]).map((t) => t.function.name)
  expect(offered).toEqual(expect.arrayContaining(['write_doc_text', 'update_block', 'create_block', 'add_alternatives']))
  expect(offered).not.toContain('propose_block')
  expect(calls).toEqual(['write_doc_text'])
  const system = String(args?.messages[0].content)
  expect(system).toMatch(/write the fix/i)
  expect(system).toMatch(/own words[^.]*add_alternatives|add_alternatives[^.]*own words/i)
  expect(r.reply).toBe('Fixed it.')
})
