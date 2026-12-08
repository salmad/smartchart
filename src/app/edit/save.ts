/* Hand writes (spec 5): a slide saved from edit mode, and a new slide linked to a table from Add slide. Both go through
   the agent's write pipeline without shortening, get the slide's checks as after a turn, and a note for the next turn's
   deck state. Each returns null when written, or why it was not. */
import { checkWrite, type Written } from '@/engine/agent/write'
import { jev as jevCall, type JevFn } from '@/engine/agent/llm'
import { judgmentChecks } from '@/engine/agent/checks'
import type { LinkedForm } from '@/engine/linked'
import { linkedBody, Refused } from '@/engine/linked-calc'
import { linkedSlide } from '@/engine/slides/links'
import type { Slide } from '@/engine/types'
import type { PageTables } from '@/app/components/TablePicker'
import { deckOf } from '../state'
import { runChecks, type TurnDeps } from '../turn'

type Deps = TurnDeps & { jev?: JevFn }

/** The pipeline on a slide that is (or will be) at `index`; why not, when it throws. */
async function written(slide: Slide, index: number, deps: Deps): Promise<Written | string> {
  const { measurer, getState } = deps, s = getState()
  try {
    return await checkWrite(slide, { style: s.style, jev: deps.jev ?? deps.models?.jev ?? jevCall, brief: '', strict: false,
      measure: (sl) => ({ issues: measurer.measure(sl, deckOf(s), index), lines: measurer.lines, warnings: measurer.warnings }) })
  } catch (e) { return `The slide could not be saved: ${e instanceof Error ? e.message : String(e)}` }
}

/** `notes`: warnings the editor adds to the slide's own (L2 on a linked slide edited by hand). */
export async function saveEdit(id: string, draft: Slide, deps: Deps, notes: readonly string[] = []): Promise<string | null> {
  const { dispatch, getState } = deps, i = getState().items.findIndex((it) => it.id === id)
  if (i < 0) return 'This slide is no longer in the deck.'
  const w = await written(draft, i, deps)
  if (typeof w === 'string') return w
  // Discarded (or the deck changed) while the pipeline ran: nothing is written.
  if (getState().editing !== id) return null
  if (!w.applied) return w.issues[0] ?? 'The slide could not be saved.'
  const items = getState().items.map((it) => (it.id === id ? { ...it, slide: w.slide, status: w.issues.length ? 'draft' as const : 'ok' as const, errors: w.issues, warnings: [...w.warnings, ...notes], checks: [] } : it))
  dispatch({ type: 'items', items, focusId: id })
  dispatch({ type: 'set', patch: { edited: [...new Set([...getState().edited, id])] } })
  dispatch({ type: 'edit', id: null })
  void runChecks(id, deps, deps.judge ?? judgmentChecks)
  return null
}

/** "From a table" in Add slide: a new chart, table or number slide made from a pivot and linked to it, after the
    current slide, titled with the pivot's name until the maker writes their own. */
export async function addLinked(link: { table: string; pivot: string; form: LinkedForm }, tables: PageTables, id: string, deps: Deps): Promise<string | null> {
  const port = { table: tables.get, workspaceName: tables.workspaceName, now: () => Date.now() }
  const body = await linkedBody(port, link, tables.workspaceId)
  if (body instanceof Refused) return body.msg
  const s = deps.getState(), at = Math.min(s.current + 1, s.items.length)
  const w = await written(linkedSlide(body, link.form), at, deps)
  if (typeof w === 'string') return w
  if (!w.applied) return w.issues[0] ?? 'The slide could not be added.'
  deps.dispatch({ type: 'insertStarter', slide: w.slide, id })
  const items = deps.getState().items.map((it) => (it.id === id ? { ...it, status: w.issues.length ? 'draft' as const : 'ok' as const, errors: w.issues, warnings: w.warnings } : it))
  deps.dispatch({ type: 'items', items, focusId: id })
  void runChecks(id, deps, deps.judge ?? judgmentChecks)
  return null
}
