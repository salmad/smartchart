/* The names of the workspace's pages, as the sidebar last listed them, for a doc's link pills: a pill that points at a
   deck, doc or roadmap of this app shows the page's name instead of its address. */
import type { PageKind, PageSummary } from '@/engine/pages/tree'

let names = new Map<string, string>()
const listeners = new Set<() => void>()
const ROUTE: Record<string, PageKind> = { d: 'deck', r: 'roadmap', doc: 'doc' }

/** The sidebar's list, kept for the pills. */
export function setPageNames(pages: readonly PageSummary[]): void {
  names = new Map(pages.map((p) => [`${p.kind}:${p.id}`, p.name]))
  listeners.forEach((l) => l())
}

/** Called when the list changes: a doc already on screen names its pills again. */
export function onPageNames(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** The page an address of this app names, with its name, or null (another site, or a page the sidebar does not list). */
export function pageName(href: string): { kind: PageKind; name: string } | null {
  try {
    const u = new URL(href, location.origin), m = u.origin === location.origin ? u.pathname.match(/^\/(d|r|doc)\/([\w-]+)\/?$/) : null
    const kind = m ? ROUTE[m[1]] : undefined, name = kind && m ? names.get(`${kind}:${m[2]}`) : undefined
    return kind && name ? { kind, name } : null
  } catch { return null }
}
