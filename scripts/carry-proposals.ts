/**
 * One-off (spec 003, R8): each stored doc proposal becomes another way to show its blocks. The original stays shown;
 * the proposal is the first other way, so stepping to it and pressing Keep does what approving it did. Each doc is
 * saved once with the version label "Proposals carried over" and its proposals are cleared in the same update, so a
 * second run finds nothing. A doc saved while this runs is left alone and carried on the next run.
 * Dry run by default; pass --apply to write. Run it on a copy of the database first.
 *
 *   DATABASE_URL=… npm run db:carry-proposals
 *   DATABASE_URL=… npm run db:carry-proposals -- --apply
 */
import { neon } from '@neondatabase/serverless'
import { docAdd, factText, formOf, keepCheck, markdownOf } from '../src/engine/alternatives.ts'
import { createFigure, createText } from '../src/engine/docs/ops.ts'
import { parseDoc } from '../src/engine/docs/parse.ts'
import { serializeDoc } from '../src/engine/docs/serialize.ts'
import { freeGroupId, runOf } from '../src/engine/tools/doc-alternatives.ts'
import type { Block, Doc, FigureBody, FigureKind } from '../src/engine/docs/types.ts'
import { makeDb } from '../api/_lib/db.ts'
import { recordDocVersion } from '../api/_lib/versions.ts'

export const LABEL = 'Proposals carried over'

/** A proposal as the `docs.proposals` column stored it (the type left the engine with proposals). */
export interface StoredProposal {
  id: string
  blockIds: string[]
  mode: 'replace' | 'insert'
  figure?: { kind: FigureKind; body: FigureBody }
  markdown?: string
  label: string
  why: string
  by: string
  at: number
  rev: number
}

export interface CarryRow { id: string; user: string; name: string; text: string; rev: number; proposals: StoredProposal[] }

export interface CarryPort {
  /** Docs that still hold proposals. */
  pending(): Promise<CarryRow[]>
  /** Saves the new text (null: the text stays) and clears the proposals, only if the doc is still at row.rev. The new rev, or null. */
  save(row: CarryRow, text: string | null): Promise<number | null>
  /** Records the saved text as a version labelled LABEL. */
  version(row: CarryRow, text: string, rev: number): Promise<void>
}

const EMPTY: Doc = { title: 'x', blocks: [] }

/** The blocks a proposal would put in, or why it can't. */
function proposed(p: StoredProposal): Block[] | string {
  if (!!p.figure === !!p.markdown) return 'it has neither or both of figure and markdown'
  const e = p.figure ? createFigure(EMPTY, 'end', p.figure.kind, p.figure.body) : createText(EMPTY, 'end', p.markdown ?? '')
  return typeof e === 'string' ? e : e.doc.blocks
}

/** The doc's text with each proposal carried over as another way; the same text when none could be. */
export function carryDoc(text: string, proposals: StoredProposal[]): { text: string; carried: number; skipped: { id: string; why: string }[] } {
  let doc = parseDoc(text).doc, carried = 0
  const skipped: { id: string; why: string }[] = []
  for (const p of proposals) {
    let run
    try { run = runOf(doc, p.blockIds) } catch (e) { skipped.push({ id: p.id, why: e instanceof Error ? e.message : String(e) }); continue }
    const shown = run.group ? run.group.blocks : doc.blocks.slice(run.from, run.to + 1)
    const made = proposed(p)
    if (typeof made === 'string') { skipped.push({ id: p.id, why: made }); continue }
    const facts = factText(shown)
    let blocks = made, keeps = keepCheck(facts, factText(blocks))
    // A figure that left words out went in front of its blocks when approved, so this way holds both.
    if (p.figure && (p.mode === 'insert' || keeps.keeps === 'drops')) { blocks = [...made, ...shown]; keeps = keepCheck(facts, factText(blocks)) }
    const r = docAdd(doc, { ...run, groupId: freeGroupId(doc) }, [{ axis: 'form', form: formOf(blocks), why: p.why, markdown: markdownOf(blocks), keeps }],
      { by: p.by, trigger: 'agent', at: p.at })
    if (!r.added.length) { skipped.push({ id: p.id, why: r.refused[0]?.reason ?? 'not added' }); continue }
    doc = r.doc
    carried++
  }
  return { text: carried ? serializeDoc(doc) : text, carried, skipped }
}

export interface CarrySummary { docs: number; carried: number; skipped: number; conflicts: number; notes: string[] }

/** Every pending doc carried over (apply) or counted (dry run). */
export async function carryAll(port: CarryPort, apply: boolean): Promise<CarrySummary> {
  const out: CarrySummary = { docs: 0, carried: 0, skipped: 0, conflicts: 0, notes: [] }
  for (const row of await port.pending()) {
    const r = carryDoc(row.text, row.proposals)
    out.skipped += r.skipped.length
    out.notes.push(...r.skipped.map((s) => `${row.id}: proposal ${s.id} skipped: ${s.why}`))
    if (apply) {
      const rev = await port.save(row, r.carried ? r.text : null)
      if (rev === null) { out.conflicts++; out.notes.push(`${row.id}: saved meanwhile; run again`); continue }
      if (r.carried) await port.version(row, r.text, rev)
    }
    if (r.carried) { out.docs++; out.carried += r.carried }
  }
  return out
}

function sqlPort(url: string): CarryPort {
  const sql = neon(url), db = makeDb(url)
  return {
    pending: async () => (await sql`select id, user_id, name, text, rev, proposals from docs where jsonb_array_length(proposals) > 0` as
      { id: string; user_id: string; name: string; text: string; rev: number; proposals: StoredProposal[] }[])
      .map((r) => ({ id: r.id, user: r.user_id, name: r.name, text: r.text, rev: r.rev, proposals: r.proposals })),
    save: async (row, text) => {
      const r = (text === null
        ? await sql`update docs set proposals = '[]'::jsonb where id = ${row.id} and rev = ${row.rev} returning rev`
        : await sql`update docs set text = ${text}, rev = rev + 1, updated_at = now(), proposals = '[]'::jsonb where id = ${row.id} and rev = ${row.rev} returning rev`) as { rev: number }[]
      return r[0]?.rev ?? null
    },
    version: (row, text, rev) => recordDocVersion(db, row.user, row.id, text, 'Occam', rev, LABEL),
  }
}

async function main() {
  const apply = process.argv.includes('--apply'), url = process.env.DATABASE_URL
  if (!url) { console.error('Set DATABASE_URL (e.g. from .env).'); process.exit(1) }
  const r = await carryAll(sqlPort(url), apply)
  for (const n of r.notes) console.log(n)
  console.log(`${apply ? 'Carried' : 'Would carry'}: ${r.carried} proposal(s) in ${r.docs} doc(s); ${r.skipped} skipped; ${r.conflicts} saved meanwhile.`)
  if (!apply && r.docs) console.log('Pass --apply to write.')
}

// Runs when started as a script; a test that imports it (vitest sets VITEST) gets only the exports.
if (!process.env.VITEST) main().catch((e) => { console.error(e); process.exit(1) })
