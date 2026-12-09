/* proposeDoc: Occam's in-app structure suggestions (Haiku via /api/glm). MCP agents use propose_block instead. */
import { complete as defaultComplete, type ChatMessage } from './llm.js'
import { describe as card, MENU } from '../slides/schema.js'
import { identify } from '../docs/ops.js'
import { readabilityChecks } from '../docs/readability.js'
import { checkKey, type DocCheck } from '../docs/checks.js'
import { checkProposal, MAX_PROPOSAL_LABEL, type DocProposal, type ProposalMode } from '../docs/proposals.js'
import { CALLOUT_FIELDS, DOC_LIMITS } from '../docs/validate.js'
import { FIGURE_KINDS, type Block, type Doc, type FigureBody, type FigureKind } from '../docs/types.js'

export type CompleteFn = typeof defaultComplete

const MAX = 8

type RawProposal = {
  blockIds: string[]
  mode: ProposalMode
  kind: string
  label: string
  why: string
  body: unknown
}

const isFigureKind = (k: string): k is FigureKind => (FIGURE_KINDS as readonly string[]).includes(k)

const lineFor = (id: string, block: Block): string => {
  switch (block.type) {
    case 'heading': return `${'#'.repeat(block.level)} ${block.text} {#${id}}`
    case 'paragraph': return `${block.text} {#${id}}`
    case 'bullets': return block.items.map((x) => `- ${x}`).join('\n') + ` {#${id}}`
    case 'numbered': return block.items.map((x, i) => `${i + 1}. ${x}`).join('\n') + ` {#${id}}`
    case 'quote': return `> ${block.text} {#${id}}`
    case 'divider': return `--- {#${id}}`
    case 'code': return `\`\`\`${block.lang}\n${block.text}\n\`\`\` {#${id}}`
    case 'figure': return `\`\`\`occam:${block.kind} {#${id}}\n${JSON.stringify(block.body, null, 2)}\n\`\`\``
    case 'raw': return block.text
    case 'alternatives': return block.blocks.map((b) => lineFor(id, b)).join('\n\n')
  }
}

export function docMarkdownWithIds(doc: Doc): string {
  const head = [`title: ${doc.title}`, doc.subtitle !== undefined && `subtitle: ${doc.subtitle}`].filter(Boolean)
  const body = identify(doc).map(({ id, block }) => lineFor(id, block)).join('\n\n')
  return `---\n${head.join('\n')}\n---\n\n${body}\n`
}

/** The figures a suggestion may use. Not a diagram: drawing one takes its whole guide (coordinates, classes, frame),
    which every suggestion call would carry; the agent draws diagrams when asked. */
function catalogue(): string {
  return FIGURE_KINDS.filter((kind) => kind !== 'diagram').map((kind) => {
    if (kind === 'callout') {
      const max = CALLOUT_FIELDS.text.max ?? 240
      return `callout: boxed note; text max ${max} characters; tones note | decision | risk`
    }
    const c = card(kind as Parameters<typeof card>[0], 'consulting', DOC_LIMITS)
    const rules = kind === 'table' ? c.rules.filter((r) => !/^(Budget|Cells):/.test(r)) : c.rules
    const extra = kind === 'table'
      ? 'As many rows and columns as the content needs; a long or wide table scrolls. Prefer grouped tables: use group rows when rows fall into categories. Keep cells short (80 characters at most reads best).'
      : kind === 'steps' ? '2–5 steps.' : kind === 'cards' ? '2–4 cards.' : ''
    return `${kind}: ${MENU[kind].summary}. ${[...rules, extra].filter(Boolean).join(' ')}`
  }).join('\n')
}

const RULES = `Up to ${MAX} suggestions across the doc, best first (most reading time saved, section main points first).
When a block fails readability, offer up to 2 different shapes on the same blockIds when both work (e.g. grouped table and bold-lead bullets) so the writer can compare.
Each suggestion targets adjacent blockIds only. mode is replace or insert.
Prefer grouped tables when rows fall into categories; steps for sequences; value cards for figures in sentences; bold-label bullets for long paragraphs.
Text suggestions keep every word (kind "text", body is Markdown). Figure suggestions may condense only if every number, name and quoted phrase is kept; otherwise use insert above the block.
Never invent figures or sources. Every number must come from the named blocks.
Reply with JSON only: {"proposals":[{"blockIds":["…"],"mode":"replace"|"insert","kind":"table"|"chart"|…|"text","label":"≤40 chars, whole words","why":"one line","body":{…}|"markdown"}]}. Omit id, by and at.`

export function proposeMessages(doc: Doc, failed: DocCheck[]): ChatMessage[] {
  const issues = failed.filter((c) => /^D[4-6]$/.test(c.id) && !c.ok).map((c) => `${c.blockId}: [${c.id}] ${c.msg}`).join('\n')
  return [
    { role: 'system', content: `You restructure consulting docs so they read through exhibits, not walls of text.\n\n${RULES}\n\nFigure catalogue:\n${catalogue()}` },
    { role: 'user', content: `Doc (Markdown, blockIds in {#…}):\n${docMarkdownWithIds(doc)}\n\nFailed readability checks:\n${issues || '(none listed)'}` },
  ]
}

function repairMessages(doc: Doc, bad: { raw: RawProposal; error: string }[]): ChatMessage[] {
  return [
    { role: 'system', content: `Fix Occam doc proposals that failed validation. Keep the same blockIds and intent. ${RULES}` },
    { role: 'user', content: `Doc excerpt:\n${docMarkdownWithIds(doc).slice(0, 12_000)}\n\nInvalid proposals (fix or drop):\n${JSON.stringify(bad.map((b) => ({ ...b.raw, error: b.error })))}` },
  ]
}

export function parseProposals(text: string): RawProposal[] {
  let o: { proposals?: unknown } | null = null
  try { o = JSON.parse(String(text).match(/\{[\s\S]*\}/)?.[0] ?? 'null') } catch { return [] }
  if (!Array.isArray(o?.proposals)) return []
  return o.proposals.filter((p): p is RawProposal =>
    !!p && Array.isArray(p.blockIds) && p.blockIds.every((x: unknown) => typeof x === 'string')
    && (p.mode === 'replace' || p.mode === 'insert') && typeof p.label === 'string' && typeof p.why === 'string' && typeof p.kind === 'string')
}

/** The model's title, whole when it fits; past the limit, cut at a word, never inside one. */
export function titleOf(label: string): string {
  const t = label.trim().replace(/\s+/g, ' ')
  if (t.length <= MAX_PROPOSAL_LABEL) return t
  const cut = t.slice(0, MAX_PROPOSAL_LABEL - 1), at = cut.lastIndexOf(' ')
  return `${(at > 20 ? cut.slice(0, at) : cut).replace(/[\s,;:–—-]+$/, '')}…`
}

const toProposal = (raw: RawProposal, rev: number, at: number, id: string): DocProposal => {
  const base = { id, blockIds: raw.blockIds, mode: raw.mode, label: titleOf(raw.label), why: raw.why.trim().slice(0, 160), by: 'Occam', at, rev }
  if (raw.kind === 'text') return { ...base, markdown: String(raw.body ?? '') }
  if (!isFigureKind(raw.kind)) return { ...base, markdown: String(raw.body ?? '') }
  return { ...base, figure: { kind: raw.kind, body: raw.body as FigureBody } }
}

const accept = (doc: Doc, list: RawProposal[], rev: number, at: number): DocProposal[] => {
  const out: DocProposal[] = []
  for (let i = 0; i < list.length && out.length < MAX; i++) {
    const id = `p_${at.toString(36)}_${i}`
    const p = toProposal(list[i], rev, at, id)
    const c = checkProposal(doc, p)
    if (c.ok) out.push({ ...p, mode: c.mode })
  }
  return out
}

const splitValid = (doc: Doc, list: RawProposal[], rev: number, at: number): { good: DocProposal[]; bad: { raw: RawProposal; error: string }[] } => {
  const good: DocProposal[] = []
  const bad: { raw: RawProposal; error: string }[] = []
  for (let i = 0; i < list.length; i++) {
    const id = `p_${at.toString(36)}_${i}`
    const p = toProposal(list[i], rev, at, id)
    const c = checkProposal(doc, p)
    if (c.ok) good.push({ ...p, mode: c.mode })
    else bad.push({ raw: list[i], error: c.error })
  }
  return { good: good.slice(0, MAX), bad }
}

/** In-app only: uses injectable complete (default: Haiku via /api/glm). Returns [] when the doc already reads well, or
    when every failed check is one the writer dismissed (`quiet`, by checkKey). */
export async function proposeDoc(
  doc: Doc,
  opts: { rev: number; complete?: CompleteFn; signal?: AbortSignal; now?: () => number; quiet?: ReadonlySet<string> },
): Promise<DocProposal[]> {
  const reads = readabilityChecks(doc).filter((c) => c.ok || !opts.quiet?.has(checkKey(c)))
  const d7ok = reads.find((c) => c.id === 'D7')?.ok ?? true
  const d46 = reads.some((c) => /^D[4-6]$/.test(c.id) && !c.ok)
  if (d7ok && !d46) return []
  const complete = opts.complete ?? defaultComplete
  const at = opts.now?.() ?? Date.now()
  const failed = reads.filter((c) => !c.ok)
  let text: string
  try {
    text = await complete({ messages: proposeMessages(doc, failed), max_tokens: 4000, temperature: 0.4, signal: opts.signal })
  } catch {
    return []
  }
  const first = parseProposals(text)
  const { good, bad } = splitValid(doc, first, opts.rev, at)
  if (bad.length) {
    try {
      const repaired = await complete({ messages: repairMessages(doc, bad), max_tokens: 4000, temperature: 0.3, signal: opts.signal })
      const extra = accept(doc, parseProposals(repaired), opts.rev, at + 1)
      const seen = new Set(good.map((p) => p.blockIds.join(',')))
      for (const p of extra) {
        const k = p.blockIds.join(',')
        if (!seen.has(k) && good.length < MAX) { seen.add(k); good.push(p) }
      }
    } catch { /* keep partial good */ }
  }
  return good.slice(0, MAX)
}
