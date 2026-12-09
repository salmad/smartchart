/* The page last opened in each workspace (a deck, a doc or a roadmap), kept in memory and in this browser, so switching
   workspace opens it at once instead of waiting on the server's list. Whoever opens it checks it is still there. */
import type { PageRef } from '@/engine/pages/tree'
import { cacheGet, cacheSet } from './cache'

const key = (workspaceId: string) => `lastPage:${workspaceId}`
const memory = new Map<string, PageRef>()

const isRef = (v: unknown): v is PageRef => {
  const r = v as Partial<PageRef> | null
  return !!r && typeof r === 'object' && typeof r.id === 'string' && (r.kind === 'deck' || r.kind === 'doc' || r.kind === 'roadmap')
}

/** Remembers the page opened in a workspace. */
export function touchLastPage(account: string, workspaceId: string, page: PageRef): void {
  const have = memory.get(workspaceId)
  if (have && have.kind === page.kind && have.id === page.id) return
  memory.set(workspaceId, { kind: page.kind, id: page.id })
  void cacheSet(account, key(workspaceId), { kind: page.kind, id: page.id })
}

/** The page last opened in the workspace, if any. */
export async function lastPageIn(account: string, workspaceId: string): Promise<PageRef | null> {
  const mem = memory.get(workspaceId)
  if (mem) return mem
  const stored = await cacheGet<unknown>(account, key(workspaceId))
  if (!isRef(stored)) return null
  memory.set(workspaceId, stored)
  return stored
}

