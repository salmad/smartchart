import { checkFieldDefs, checkFieldPatch, convertField, isIsoDate, pruneInvalidFieldValues, stripField } from './fields.js'
import type { BuiltinId, FieldDef, FieldValue, Issue, IssueEvent, Pivot, RoadmapState, SprintRhythm, Status, TableLayout } from './types.js'
import { checkPivot, MAX_PIVOTS } from './pivot.js'
import { checkBuiltins, checkLayout, switchedOff, syncLayout } from './builtins.js'
import { MAX_TITLE, STATUSES } from './types.js'
import { canParent, issueTree, siblingKey, subtree } from './tree.js'
import { checkRhythm, currentSprint, sprintOf } from './sprints.js'

export type IssueProps = Partial<Pick<Issue, 'title' | 'status' | 'assignee' | 'start' | 'due' | 'sprint'>> & {
  fields?: Record<string, FieldValue | null>
}

export type RoadmapOp =
  | {
      op: 'create'
      issues: { id: string; parentId: string | null; title: string; after?: string; inheritFields?: boolean; props?: IssueProps }[]
    }
  | { op: 'set'; ids: string[]; props: IssueProps }
  | { op: 'move'; id: string; parentId: string | null; before?: string; after?: string }
  | { op: 'delete'; ids: string[] }
  | { op: 'restore'; ids: string[] }
  | {
      op: 'roadmap'
      name?: string
      fields?: FieldDef[]
      sprints?: { start: string; weeks: number } | null
      builtins?: BuiltinId[]
      layout?: TableLayout
      /** The whole list: create, change and delete are all a new list. */
      pivots?: Pivot[]
    }
  | { op: 'rollover'; today: string }
  | { op: 'duplicate'; copies: { id: string; sourceId: string }[] }

/** Who rollover writes as; not a workspace member. */
export const SYSTEM_USER = 'occam'

const OPEN: readonly Status[] = ['todo', 'in_progress', 'blocked']

/** True when the rhythm is running and unfinished work has not yet been moved into the current sprint. */
export function rolloverDue(r: { sprints: SprintRhythm | null; builtins: readonly BuiltinId[] }, today: string): boolean {
  if (!r.sprints || !r.builtins.includes('sprint')) return false
  const current = currentSprint(r.sprints, today)
  return current !== null && r.sprints.rolled !== current.start
}

export interface OpCtx {
  by: string
  byClient: string
  now: number
  members: string[]
}

export type OpResult = { state: RoadmapState; changed: Issue[]; events: IssueEvent[] } | { refused: string }

const clonePivot = (p: Pivot): Pivot => structuredClone(p)

/** A new list of pivots, checked: new and changed pivots must name columns the table has; one left broken by a deleted
    field is kept as it is, so it never blocks writes to the others or its own deletion. */
function checkPivots(list: unknown, r: RoadmapState['roadmap']): 'ok' | string {
  if (!Array.isArray(list)) return 'Pivots are a list.'
  if (list.length > MAX_PIVOTS) return `A table holds at most ${MAX_PIVOTS} pivots.`
  const ids = new Set<string>()
  for (const p of list as Pivot[]) {
    if (!p || typeof p.id !== 'string' || !p.id) return 'Every pivot needs an id.'
    if (ids.has(p.id)) return `Two pivots share the id ${p.id}.`
    ids.add(p.id)
    const stored = r.pivots.find((o) => o.id === p.id)
    const unchanged = stored !== undefined && JSON.stringify(stored) === JSON.stringify(p)
    const check = checkPivot(p, { ...r, pivots: list as Pivot[] })
    if (check !== 'ok' && !(unchanged && !/already/.test(check))) return check
  }
  return 'ok'
}

const clone = (s: RoadmapState): RoadmapState => ({
  roadmap: {
    ...s.roadmap,
    sprints: s.roadmap.sprints ? { ...s.roadmap.sprints } : null,
    fields: s.roadmap.fields.map((f) => ({ ...f, options: f.options?.map((o) => ({ ...o })) })),
    builtins: [...s.roadmap.builtins],
    layout: { ...s.roadmap.layout, columns: s.roadmap.layout.columns.map((c) => ({ ...c })) },
    pivots: s.roadmap.pivots.map(clonePivot),
  },
  issues: s.issues.map((i) => ({ ...i, fields: { ...i.fields } })),
})

const isStatus = (v: unknown): v is Status => typeof v === 'string' && (STATUSES as readonly string[]).includes(v)

function ev(ctx: OpCtx, what: IssueEvent['what'], issueId: string | null, changes: IssueEvent['changes']): IssueEvent {
  return { issueId, by: ctx.by, byClient: ctx.byClient, at: ctx.now, what, changes }
}

function validateDate(v: string | null): 'ok' | string {
  if (v === null) return 'ok'
  if (!isIsoDate(v)) return 'Dates must be YYYY-MM-DD.'
  return 'ok'
}

function validateDates(start: string | null, due: string | null): 'ok' | string {
  const a = validateDate(start)
  if (a !== 'ok') return a
  const b = validateDate(due)
  if (b !== 'ok') return b
  if (start !== null && due !== null && start > due) return 'Start must be before due.'
  return 'ok'
}

function validateAssignee(assignee: string | null, members: string[]): 'ok' | string {
  if (assignee !== null && !members.includes(assignee)) return 'Assignee must be someone in this workspace.'
  return 'ok'
}

function applyProps(
  target: Issue,
  props: IssueProps,
  defs: FieldDef[],
  members: string[],
  sprints: SprintRhythm | null,
  today: string,
  builtins: readonly BuiltinId[],
): { issue: Issue; changes: IssueEvent['changes'] } | { refused: string } {
  // A built-in that is off keeps its values but takes no writes.
  for (const b of ['status', 'assignee', 'start', 'due', 'sprint'] as const) {
    if (props[b] !== undefined && !builtins.includes(b)) return { refused: switchedOff(b) }
  }
  const next = { ...target, fields: { ...target.fields } }
  const changes: IssueEvent['changes'] = []

  if (props.title !== undefined) {
    if (typeof props.title !== 'string') return { refused: 'Every issue needs a title.' }
    const title = props.title.trim()
    if (!title) return { refused: 'Every issue needs a title.' }
    if (title.length > MAX_TITLE) return { refused: `Titles are ${MAX_TITLE} characters at most.` }
    if (title !== target.title) {
      changes.push({ path: 'title', from: target.title, to: title })
      next.title = title
    }
  }
  if (props.status !== undefined) {
    if (!isStatus(props.status)) return { refused: 'Unknown status.' }
    if (props.status !== target.status) {
      changes.push({ path: 'status', from: target.status, to: props.status })
      next.status = props.status
    }
  }
  if (props.assignee !== undefined) {
    const v = validateAssignee(props.assignee, members)
    if (v !== 'ok') return { refused: v }
    if (props.assignee !== target.assignee) {
      changes.push({ path: 'assignee', from: target.assignee, to: props.assignee })
      next.assignee = props.assignee
    }
  }
  const start = props.start !== undefined ? props.start : next.start
  const due = props.due !== undefined ? props.due : next.due
  if (props.start !== undefined || props.due !== undefined) {
    const v = validateDates(start, due)
    if (v !== 'ok') return { refused: v }
    if (props.start !== undefined && props.start !== target.start) {
      changes.push({ path: 'start', from: target.start, to: props.start })
      next.start = props.start
    }
    if (props.due !== undefined && props.due !== target.due) {
      changes.push({ path: 'due', from: target.due, to: props.due })
      next.due = props.due
    }
  }
  if (props.sprint !== undefined) {
    if (props.sprint !== null) {
      if (!sprints) return { refused: "Sprints aren't set up for this roadmap." }
      if (typeof props.sprint !== 'string' || !isIsoDate(props.sprint)) return { refused: 'Dates must be YYYY-MM-DD.' }
      const found = sprintOf(sprints, props.sprint)
      if (!found) return { refused: `Sprints start on ${sprints.start}.` }
      if (found.end < today) return { refused: 'That sprint has ended.' }
      if (found.start !== target.sprint) {
        changes.push({ path: 'sprint', from: target.sprint, to: found.start })
        next.sprint = found.start
        next.carried = 0
      }
    } else if (target.sprint !== null) {
      changes.push({ path: 'sprint', from: target.sprint, to: null })
      next.sprint = null
      next.carried = 0
    }
  }
  if (props.fields) {
    const check = checkFieldPatch(defs, props.fields, members)
    if (check !== 'ok') return { refused: check }
    const merged = { ...next.fields }
    for (const [k, v] of Object.entries(props.fields)) {
      // false unticks a checkbox: an unticked box stores nothing, like every empty value.
      if (v === null || v === false) delete merged[k]
      else merged[k] = v
    }
    if (JSON.stringify(merged) !== JSON.stringify(target.fields)) {
      changes.push({ path: 'fields', from: target.fields, to: merged })
      next.fields = merged
    }
  }
  return { issue: next, changes }
}

function markedSubtree(issues: Issue[], rootId: string, mark: number): Issue[] {
  const marked = issues.filter((i) => i.deletedAt === mark)
  const out: Issue[] = []
  const walk = (id: string) => {
    const node = marked.find((i) => i.id === id)
    if (!node) return
    out.push(node)
    for (const c of marked.filter((i) => i.parentId === id)) walk(c.id)
  }
  walk(rootId)
  return out
}

function liveSubtree(issues: Issue[], rootId: string): Issue[] {
  const tree = issueTree(issues)
  const root = tree.get(rootId)
  if (!root || root.deletedAt !== null) return []
  const out: Issue[] = []
  const walk = (node: Issue) => {
    if (node.deletedAt !== null) return
    out.push(node)
    for (const c of tree.children(node.id)) walk(c)
  }
  walk(root)
  return out
}

function selectionRoots(copies: { sourceId: string }[], issues: Issue[]): string[] {
  const sourceIds = new Set(copies.map((c) => c.sourceId))
  const tree = issueTree(issues)
  const roots: string[] = []
  for (const sourceId of sourceIds) {
    const src = tree.get(sourceId)
    if (!src) continue
    if (src.parentId === null || !sourceIds.has(src.parentId)) roots.push(sourceId)
  }
  return roots
}

/** Mint ids for every live node under the selection roots before a duplicate op. */
export function buildDuplicateCopies(
  selected: Iterable<string>,
  issues: Issue[],
  mint: () => string,
): { id: string; sourceId: string }[] {
  const sourceIds = [...selected]
  if (!sourceIds.length) return []
  const stubs = sourceIds.map((sourceId) => ({ sourceId, id: '' }))
  const roots = selectionRoots(stubs, issues)
  const copies: { id: string; sourceId: string }[] = []
  for (const rootId of roots) {
    for (const node of liveSubtree(issues, rootId)) {
      copies.push({ id: mint(), sourceId: node.id })
    }
  }
  return copies
}

function issuesToRestore(all: Issue[], startId: string): Issue[] {
  const byId = new Map(all.map((i) => [i.id, i]))
  let cur = byId.get(startId)
  if (!cur?.deletedAt) return []
  const seen = new Set<string>()
  const out: Issue[] = []
  while (cur) {
    if (cur.deletedAt) {
      for (const n of markedSubtree(all, cur.id, cur.deletedAt)) {
        if (seen.has(n.id)) continue
        seen.add(n.id)
        out.push(n)
      }
    }
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  return out
}

export function applyOp(s: RoadmapState, op: RoadmapOp, ctx: OpCtx): OpResult {
  const draft = clone(s)
  const changed = new Map<string, Issue>()
  const events: IssueEvent[] = []
  const seq = draft.roadmap.seq + 1

  const write = (row: Issue) => {
    const next = { ...row, seq, updatedAt: ctx.now }
    const idx = draft.issues.findIndex((i) => i.id === row.id)
    if (idx >= 0) draft.issues[idx] = next
    else draft.issues.push(next)
    changed.set(next.id, next)
    return next
  }

  const get = (id: string) => draft.issues.find((i) => i.id === id)
  const todayOfOp = new Date(ctx.now).toISOString().slice(0, 10)

  const flat = !draft.roadmap.builtins.includes('subrows')

  if (op.op === 'create') {
    for (const row of op.issues) {
      if (flat && row.parentId !== null) return { refused: switchedOff('subrows') }
      // With sub-rows off a row typed after another sits with it, under its stored parent, so it shows right after it.
      const parentId = flat && row.after ? (get(row.after)?.parentId ?? null) : row.parentId
      const parentCheck = canParent(draft.issues, row.id, parentId)
      if (parentCheck !== 'ok') return { refused: parentCheck }
      if (get(row.id)) return { refused: 'That issue already exists.' }
      if (typeof row.title !== 'string') return { refused: 'Every issue needs a title.' }
      const title = row.title.trim()
      if (!title) return { refused: 'Every issue needs a title.' }
      if (title.length > MAX_TITLE) return { refused: `Titles are ${MAX_TITLE} characters at most.` }
      const parent = parentId ? get(parentId) : undefined
      if (parentId && !parent) return { refused: 'No such issue.' }
      let next: Issue = {
        id: row.id,
        number: draft.roadmap.nextNumber,
        parentId: parentId,
        sortKey: siblingKey(draft.issues, parentId, { after: row.after }),
        title,
        status: 'todo',
        assignee: null,
        start: null,
        due: null,
        sprint: null,
        carried: 0,
        fields: row.inheritFields === false || flat ? {} : parent ? { ...parent.fields } : {},
        bodyRev: 0,
        seq,
        createdBy: ctx.by,
        createdAt: ctx.now,
        updatedAt: ctx.now,
        deletedAt: null,
      }
      if (row.props) {
        const applied = applyProps(next, row.props, draft.roadmap.fields, ctx.members, draft.roadmap.sprints, todayOfOp, draft.roadmap.builtins)
        if ('refused' in applied) return applied
        next = applied.issue
      }
      write(next)
      draft.roadmap.nextNumber += 1
      events.push(ev(ctx, 'created', next.id, [{ path: 'title', from: null, to: next.title }]))
    }
  } else if (op.op === 'set') {
    for (const id of op.ids) {
      const target = get(id)
      if (!target || target.deletedAt !== null) return { refused: 'No such issue.' }
      const applied = applyProps(target, op.props, draft.roadmap.fields, ctx.members, draft.roadmap.sprints, todayOfOp, draft.roadmap.builtins)
      if ('refused' in applied) return applied
      if (!applied.changes.length) continue
      write(applied.issue)
      events.push(ev(ctx, 'set', id, applied.changes))
    }
  } else if (op.op === 'move') {
    const target = get(op.id)
    if (!target || target.deletedAt !== null) return { refused: 'No such issue.' }
    // With sub-rows off the table is flat: a move reorders, and a row keeps the parent it has for when they come back.
    if (flat && op.parentId !== null && op.parentId !== target.parentId) return { refused: switchedOff('subrows') }
    const parentId = flat ? target.parentId : op.parentId
    if (flat) {
      // A row reorders among its stored siblings only; beside a row from another family it stays where it is.
      const anchor = op.before ?? op.after
      const sibling = anchor ? get(anchor) : undefined
      if (!sibling || sibling.deletedAt !== null || sibling.parentId !== parentId) return { state: s, changed: [], events: [] }
    }
    const parentCheck = canParent(draft.issues, op.id, parentId)
    if (parentCheck !== 'ok') return { refused: parentCheck }
    const sortKey = siblingKey(draft.issues, parentId, { before: op.before, after: op.after }, op.id)
    write({ ...target, parentId, sortKey })
    events.push(
      ev(ctx, 'moved', op.id, [
        { path: 'parentId', from: target.parentId, to: parentId },
        { path: 'sortKey', from: target.sortKey, to: sortKey },
      ]),
    )
  } else if (op.op === 'delete') {
    const at = ctx.now
    const gone = new Set<string>()
    for (const id of op.ids) {
      const root = get(id)
      if (!root) return { refused: 'No such issue.' }
      if (root.deletedAt !== null || gone.has(id)) continue
      if (flat) {
        // Each row stands alone: its children stay, one level up, so they come back under its parent.
        for (const kid of draft.issues.filter((i) => i.parentId === id && i.deletedAt === null && !op.ids.includes(i.id))) {
          const sortKey = siblingKey(draft.issues, root.parentId, {}, kid.id)
          write({ ...kid, parentId: root.parentId, sortKey })
          events.push(ev(ctx, 'moved', kid.id, [{ path: 'parentId', from: id, to: root.parentId }, { path: 'sortKey', from: kid.sortKey, to: sortKey }]))
        }
      }
      for (const node of flat ? [root] : subtree(draft.issues, id)) {
        if (gone.has(node.id)) continue
        gone.add(node.id)
        write({ ...node, deletedAt: at })
        events.push(ev(ctx, 'deleted', node.id, [{ path: 'deletedAt', from: null, to: at }]))
      }
    }
  } else if (op.op === 'restore') {
    const back = new Set<string>()
    for (const id of op.ids) {
      if (back.has(id)) continue
      const nodes = issuesToRestore(draft.issues, id)
      if (!nodes.length) return { refused: 'No such issue.' }
      for (const node of nodes) {
        if (back.has(node.id)) continue
        back.add(node.id)
        const live = get(node.id)
        if (live?.deletedAt === null) continue
        write({ ...node, deletedAt: null })
        events.push(ev(ctx, 'restored', node.id, [{ path: 'deletedAt', from: node.deletedAt, to: null }]))
      }
    }
  } else if (op.op === 'duplicate') {
    if (!op.copies.length) return { refused: 'Select an issue to duplicate.' }

    const bySource = new Map<string, string>()
    for (const { id, sourceId } of op.copies) {
      if (bySource.has(sourceId)) return { refused: 'Each copy needs its own id.' }
      bySource.set(sourceId, id)
    }

    const newIds = op.copies.map((c) => c.id)
    if (new Set(newIds).size !== newIds.length) return { refused: 'Each copy needs its own id.' }
    for (const id of newIds) {
      if (get(id)) return { refused: 'That issue already exists.' }
    }

    const sourceIds = new Set(bySource.keys())
    for (const sourceId of sourceIds) {
      const src = get(sourceId)
      const isRoot = !src?.parentId || !sourceIds.has(src.parentId)
      if (isRoot && (!src || src.deletedAt !== null)) return { refused: 'No such issue.' }
    }

    const roots = (flat ? [...sourceIds] : selectionRoots(op.copies, draft.issues)).sort((a, b) => (get(a)?.sortKey ?? '').localeCompare(get(b)?.sortKey ?? ''))

    // With sub-rows off a row is copied alone.
    const copied = (rootId: string) => (flat ? liveSubtree(draft.issues, rootId).slice(0, 1) : liveSubtree(draft.issues, rootId))
    for (const rootId of roots) {
      for (const node of copied(rootId)) {
        if (!bySource.has(node.id)) return { refused: 'Duplicate needs a new id for each issue.' }
      }
    }

    const tree = issueTree(draft.issues)
    const toCreate: Issue[] = []
    for (const rootId of roots) {
      toCreate.push(...copied(rootId))
    }

    let nextNum = draft.roadmap.nextNumber
    const dupRoots = new Set(roots)

    for (const source of toCreate) {
      const newId = bySource.get(source.id)
      if (!newId) return { refused: 'Duplicate needs a new id for each issue.' }
      let parentId: string | null
      let sortKey: string

      if (dupRoots.has(source.id)) {
        parentId = source.parentId
        sortKey = siblingKey(draft.issues, parentId, { after: source.id })
      } else {
        const mappedParent = source.parentId ? bySource.get(source.parentId) : null
        if (!source.parentId || !mappedParent) {
          return { refused: 'Duplicate needs a new id for each issue.' }
        }
        parentId = mappedParent
        const srcSiblings = tree.children(source.parentId).filter((i) => i.deletedAt === null)
        const idx = srcSiblings.findIndex((s) => s.id === source.id)
        let after: string | undefined
        for (let j = idx - 1; j >= 0; j--) {
          const prevNew = bySource.get(srcSiblings[j].id)
          if (prevNew && draft.issues.some((i) => i.id === prevNew)) {
            after = prevNew
            break
          }
        }
        sortKey = siblingKey(draft.issues, parentId, after ? { after } : {})
      }

      const parentCheck = canParent(draft.issues, newId, parentId)
      if (parentCheck !== 'ok') return { refused: parentCheck }

      const next: Issue = {
        id: newId,
        number: nextNum,
        parentId,
        sortKey,
        title: source.title,
        status: source.status,
        assignee: source.assignee,
        start: source.start,
        due: source.due,
        sprint: source.sprint,
        carried: 0,
        fields: { ...source.fields },
        bodyRev: 0,
        seq,
        createdBy: ctx.by,
        createdAt: ctx.now,
        updatedAt: ctx.now,
        deletedAt: null,
      }
      nextNum += 1
      write(next)
      events.push(
        ev(ctx, 'created', newId, [
          { path: 'title', from: null, to: next.title },
          { path: 'duplicatedFrom', from: null, to: source.id },
        ]),
      )
    }
    draft.roadmap.nextNumber = nextNum
  } else if (op.op === 'roadmap') {
    if (op.builtins !== undefined) {
      const check = checkBuiltins(op.builtins)
      if (check !== 'ok') return { refused: check }
      const before = draft.roadmap.builtins
      if (before.length !== op.builtins.length || before.some((b) => !op.builtins?.includes(b))) {
        events.push(ev(ctx, 'set', null, [{ path: 'builtins', from: before, to: op.builtins }]))
        draft.roadmap.builtins = [...op.builtins]
      }
    }
    if (op.fields !== undefined) {
      const check = checkFieldDefs(op.fields)
      if (check !== 'ok') return { refused: check }
      const oldIds = new Set(draft.roadmap.fields.map((f) => f.id))
      const newIds = new Set(op.fields.map((f) => f.id))
      for (const fieldId of oldIds) {
        if (newIds.has(fieldId)) continue
        for (const row of stripField(draft.issues, fieldId)) write(row)
      }
      // A type change converts the values where nothing is lost, else refuses the whole write with the count.
      for (const to of op.fields) {
        const from = draft.roadmap.fields.find((f) => f.id === to.id)
        if (!from || from.type === to.type) continue
        const converted = convertField(draft.issues, from, to)
        if ('refused' in converted) return { refused: converted.refused }
        for (const row of converted.rows) {
          const before = get(row.id)
          if (!before) continue
          write(row)
          events.push(ev(ctx, 'set', row.id, [{ path: 'fields', from: before.fields, to: row.fields }]))
        }
      }
      draft.roadmap.fields = op.fields
      for (const row of pruneInvalidFieldValues(draft.issues, op.fields, ctx.members)) {
        const before = get(row.id)
        if (!before) continue
        write(row)
        events.push(ev(ctx, 'set', row.id, [{ path: 'fields', from: before.fields, to: row.fields }]))
      }
      events.push(ev(ctx, 'fields', null, [{ path: 'fields', from: s.roadmap.fields, to: op.fields }]))
    }
    if (op.layout !== undefined) {
      const check = checkLayout(op.layout, draft.roadmap.builtins, draft.roadmap.fields)
      if (check !== 'ok') return { refused: check }
      const layout: TableLayout = { columns: op.layout.columns.map((c) => (c.width === undefined ? { id: c.id } : { id: c.id, width: c.width })), title: op.layout.title.trim(), keys: op.layout.keys }
      if (JSON.stringify(layout) !== JSON.stringify(draft.roadmap.layout)) {
        events.push(ev(ctx, 'set', null, [{ path: 'layout', from: draft.roadmap.layout, to: layout }]))
        draft.roadmap.layout = layout
      }
    } else if (op.builtins !== undefined || op.fields !== undefined) {
      draft.roadmap.layout = syncLayout(draft.roadmap.layout, draft.roadmap.builtins, draft.roadmap.fields)
    }
    if (op.sprints !== undefined) {
      if (!draft.roadmap.builtins.includes('sprint')) return { refused: switchedOff('sprint') }
      if (op.sprints === null) {
        if (draft.roadmap.sprints) events.push(ev(ctx, 'set', null, [{ path: 'sprints', from: draft.roadmap.sprints, to: null }]))
        draft.roadmap.sprints = null
      } else {
        const check = checkRhythm(op.sprints)
        if (check !== 'ok') return { refused: check }
        const cur = draft.roadmap.sprints
        if (!cur || cur.start !== op.sprints.start || cur.weeks !== op.sprints.weeks) {
          const next = { start: op.sprints.start, weeks: op.sprints.weeks, rolled: null }
          events.push(ev(ctx, 'set', null, [{ path: 'sprints', from: cur, to: next }]))
          draft.roadmap.sprints = next
        }
      }
    }
    if (op.pivots !== undefined) {
      const check = checkPivots(op.pivots, draft.roadmap)
      if (check !== 'ok') return { refused: check }
      const pivots = op.pivots.map((p) => ({ ...clonePivot(p), name: p.name.trim() }))
      if (JSON.stringify(pivots) !== JSON.stringify(draft.roadmap.pivots)) {
        events.push(ev(ctx, 'set', null, [{ path: 'pivots', from: draft.roadmap.pivots, to: pivots }]))
        draft.roadmap.pivots = pivots
      }
    }
    if (op.name !== undefined) {
      if (typeof op.name !== 'string') return { refused: 'Every roadmap needs a name.' }
      const name = op.name.trim()
      if (!name) return { refused: 'Every roadmap needs a name.' }
      if (name !== draft.roadmap.name) {
        events.push(ev(ctx, 'set', null, [{ path: 'name', from: draft.roadmap.name, to: name }]))
        draft.roadmap.name = name
      }
    }
  } else if (op.op === 'rollover') {
    // Not due means nothing to write: no seq bump, no events.
    if (!rolloverDue(draft.roadmap, op.today)) return { state: draft, changed: [], events: [] }
    const rhythm = draft.roadmap.sprints as SprintRhythm
    const current = currentSprint(rhythm, op.today) as NonNullable<ReturnType<typeof currentSprint>>
    for (const row of [...draft.issues]) {
      if (row.deletedAt !== null || row.sprint === null || row.sprint >= current.start) continue
      if (!OPEN.includes(row.status)) continue
      write({ ...row, sprint: current.start, carried: row.carried + 1 })
      events.push({ issueId: row.id, by: SYSTEM_USER, byClient: ctx.byClient, at: ctx.now, what: 'set', changes: [{ path: 'sprint', from: row.sprint, to: current.start }] })
    }
    draft.roadmap.sprints = { ...rhythm, rolled: current.start }
  }

  draft.roadmap.seq = seq
  return { state: draft, changed: [...changed.values()], events }
}
