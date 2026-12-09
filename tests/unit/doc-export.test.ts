/* The Markdown export: the doc file as saved, with only the shown alternative of each group of alternatives (spec 003). */
import { expect, test, vi } from 'vitest'

const saved: { name: string; text: string }[] = []
vi.mock('@/app/download', () => ({ downloadText: (name: string, text: string) => saved.push({ name, text }), fileName: (s: string) => s }))
const { exportDocMarkdown } = await import('@/app/doc-export')

test('the Markdown export drops the markers and the alternatives', () => {
  const opener = JSON.stringify({ shown: { id: 'a_2' }, others: [{ meta: { id: 'a_1' }, markdown: 'Hidden alternative.' }] })
  exportDocMarkdown('Memo', `---\ntitle: Memo\n---\n\n\`\`\`occam:alternatives {#g}\n${opener}\n\`\`\`\n\nShown way.\n\n\`\`\`occam:end {#g}\n\`\`\`\n`)
  expect(saved[0].text).toBe('---\ntitle: Memo\n---\n\nShown way.\n')
})
