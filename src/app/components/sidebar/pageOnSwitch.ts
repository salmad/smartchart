/* Which page opens when the maker switches workspace: the one they last had open there, or else the one changed most
   recently. Answered from what this browser already has whenever it can, so the switch does not wait on the server. */
import type { PageRef, PageSummary } from '@/engine/pages/tree'

interface Known {
  /** The page last opened in the workspace, if this browser remembers one. */
  last: PageRef | null
  /** The workspace's page list, when this tab has read it (or it was stored); null when it hasn't. */
  pages: PageSummary[] | null
  /** Whether this browser holds a copy of the page, so it can open without the list to vouch for it. */
  hasCopy: (page: PageRef) => Promise<boolean>
  /** The server's decks, most recent first: asked only when nothing above answers. */
  listDecks: () => Promise<{ id: string; slides: number }[]>
}

/** Null: nothing to open, start a new deck. */
export async function pageOnSwitch({ last, pages, hasCopy, listDecks }: Known): Promise<PageRef | null> {
  if (last && (pages ? pages.some((p) => p.kind === last.kind && p.id === last.id) : await hasCopy(last))) return last
  if (pages) {
    const recent = pages.filter((p) => p.kind !== 'deck' || (p.slides ?? 0) > 0).sort((a, b) => b.updated - a.updated)[0]
    return recent ? { kind: recent.kind, id: recent.id } : null
  }
  const first = (await listDecks().catch(() => [])).find((d) => d.slides > 0)
  return first ? { kind: 'deck', id: first.id } : null
}
