// The Db contract: what every Db (the fake and the SQL one) must do about workspaces, members, invites and docs.
// Each test makes its own users, so the suite runs on a shared database too.
import { describe, expect, it } from 'vitest'
import { canMove, NO_EDIT } from '../../src/engine/pages/tree'
import { ISSUE_CYCLE } from '../../src/engine/roadmaps/tree'
import type { FieldDef } from '../../src/engine/roadmaps/types'
import type { Db } from '../../api/_lib/db'
import type { Role } from '../../api/_lib/access'
import type { Slide } from '../../src/engine/types'
import type { Tree } from '../../src/engine/versions'
import type { DocTree } from '../../src/engine/docs/versions'
import type { Block } from '../../src/engine/docs/types'
import { seedUser, type SeedUser } from './fakes'

const DAY = 86_400_000
let run = 0

/** Fresh users and ids per test: ann, bob and cy, and a deck id maker. */
function people() {
  const k = `${Date.now().toString(36)}${++run}`
  const user = (name: string): SeedUser => ({ id: `u_${name.toLowerCase()}_${k}`, email: `${name.toLowerCase()}.${k}@example.com`, name })
  let n = 0
  return { ann: user('Ann'), bob: user('Bob'), cy: user('Cy'), id: (p = 'd') => `${p}_${k}_${++n}` }
}

/** `who` joins ann's workspace `ws` with `role`, through an invite as the app does it. */
async function join(db: Db, owner: SeedUser, ws: string, who: SeedUser, role: Role) {
  const token = `t_${who.id}_${role}_${ws}`
  expect(await db.addInvite(owner.id, ws, who.email, role, token, Date.now() + DAY)).toBe('ok')
  expect(await db.acceptInvite(who, token, Date.now())).toMatchObject({ workspaceId: ws })
}

const deck = (title: string) => ({ items: [{ id: 's_1', slide: { template: 'cover', title } }] })
const version = (rev: number) => ({
  replace: null, rev, key: `k${rev}`, at: Date.now(),
  meta: { by: 'Occam', turn: null, label: null },
  tree: { style: 'pitch', theme: 'paper', accent: null, slides: [['s_1', 'h1']] } as Tree,
  blobs: new Map<string, Slide>([['h1', { template: 'cover', title: 'Q3' } as unknown as Slide]]),
})

const docVersion = (rev: number) => ({
  replace: null, rev, key: `k${rev}`, at: Date.now(),
  meta: { by: 'Ann', turn: null, label: null },
  tree: { title: 'Memo', blocks: ['h1'] } as DocTree,
  blobs: new Map<string, Block>([['h1', { type: 'paragraph', text: 'Hello' }]]),
})

export function dbContract(name: string, make: () => Promise<Db>) {
  describe(`Db contract (${name})`, () => {
    it('a user’s first workspace is personal and holds their decks', async () => {
      const db = await make(), { ann, id } = people(), d1 = id(), d2 = id()
      await db.putDeck(ann.id, d1, 'One', deck('One'), {}, 0)
      await db.putDeck(ann.id, d2, 'Two', deck('Two'), {}, 0)
      const ws = await db.ensureWorkspace(ann)
      expect(await db.ensureWorkspace(ann)).toBe(ws)
      expect(await db.listWorkspaces(ann.id)).toMatchObject([{ id: ws, personal: true, role: 'owner', name: 'Ann’s workspace', members: 1 }])
      expect((await db.listDecks(ann.id, ws)).map((d) => d.id).sort()).toEqual([d1, d2].sort())
    })

    it('a member sees the workspace’s decks; a non-member sees nothing', async () => {
      const db = await make(), { ann, bob, cy, id } = people(), d = id()
      const ws = await seedUser(db, ann)
      await seedUser(db, cy)
      await db.putDeck(ann.id, d, 'Board', deck('Board'), {}, 0, { workspaceId: ws })
      await join(db, ann, ws, bob, 'editor')
      expect((await db.listDecks(bob.id, ws)).map((x) => x.id)).toEqual([d])
      expect((await db.getDeck(bob.id, d))?.role).toBe('editor')
      expect(await db.putDeck(bob.id, d, 'Board', deck('Bob was here'), {}, 1)).toEqual({ rev: 2 })
      expect(await db.deckRole(bob.id, d)).toBe('editor')

      expect(await db.listDecks(cy.id, ws)).toEqual([])
      expect(await db.getDeck(cy.id, d)).toBeNull()
      expect(await db.getDeckMeta(cy.id, d)).toBeNull()
      expect(await db.deckRole(cy.id, d)).toBeNull()
      expect(await db.listMembers(cy.id, ws)).toBeNull()
      expect(await db.putDeck(cy.id, d, 'Mine now', deck('x'), {}, 2)).toBe('foreign')
      expect(await db.deleteDeck(cy.id, d)).toBe(false)
      expect(await db.shareDeck(cy.id, d, true)).toBeUndefined()
      expect(await db.listVersions(cy.id, d)).toEqual([])
      expect(await db.eventsSince(cy.id, d, 0)).toEqual([])
    })

    it('a viewer reads and cannot write', async () => {
      const db = await make(), { ann, cy, id } = people(), d = id()
      const ws = await seedUser(db, ann)
      await db.putDeck(ann.id, d, 'Board', deck('Board'), {}, 0, { workspaceId: ws })
      await db.writeVersion(ann.id, d, version(1))
      await join(db, ann, ws, cy, 'viewer')

      expect((await db.listDecks(cy.id, ws)).map((x) => x.id)).toEqual([d])
      expect((await db.getDeck(cy.id, d))?.role).toBe('viewer')
      expect((await db.getDeckMeta(cy.id, d))?.role).toBe('viewer')
      expect(await db.putDeck(cy.id, d, 'Board', deck('Cy'), {}, 1)).toBe('foreign')
      expect(await db.deleteDeck(cy.id, d)).toBe(false)
      expect(await db.setPresence(cy.id, d, { editing: { slideId: 's_1', until: 9 } })).toBe(false)
      expect(await db.shareDeck(cy.id, d, true)).toBeUndefined()
      await db.writeVersion(cy.id, d, version(2))
      expect((await db.listVersions(ann.id, d)).map((v) => v.rev)).toEqual([1])
      await db.addEvents(cy.id, d, [{ rev: 2, by: 'Claude Code', slideId: 's_1', what: 'updated', paths: ['title'] }])
      expect(await db.eventsSince(ann.id, d, 0)).toEqual([])
      expect((await db.getDeck(ann.id, d))?.rev).toBe(1)
    })

    it('versions, blobs and events follow the deck, not the writer', async () => {
      const db = await make(), { ann, bob, id } = people(), d = id()
      const ws = await seedUser(db, ann)
      await db.putDeck(ann.id, d, 'Board', deck('Board'), {}, 0, { workspaceId: ws })
      await join(db, ann, ws, bob, 'editor')
      await db.putDeck(bob.id, d, 'Board', deck('Bob'), {}, 1)
      await db.writeVersion(bob.id, d, version(2))
      await db.addEvents(bob.id, d, [{ rev: 2, by: 'Claude Code', slideId: 's_1', what: 'updated', paths: ['title'] }])
      expect((await db.listVersions(ann.id, d)).map((v) => v.rev)).toEqual([2])
      expect((await db.versionHead(ann.id, d))?.n).toBe(1)
      expect((await db.blobs(ann.id, d, ['h1'])).map((b) => b.hash)).toEqual(['h1'])
      expect((await db.eventsSince(ann.id, d, 0)).map((e) => e.rev)).toEqual([2])
    })

    it('a new deck lands only where the writer can edit', async () => {
      const db = await make(), { ann, bob, cy, id } = people()
      const annWs = await seedUser(db, ann), bobWs = await seedUser(db, bob)
      await join(db, ann, annWs, cy, 'viewer')
      expect(await db.putDeck(cy.id, id(), 'Sneaky', deck('x'), {}, 0, { workspaceId: annWs })).toBe('foreign')
      expect(await db.listDecks(ann.id, annWs)).toEqual([])

      const d = id()
      await db.putDeck(ann.id, d, 'Board', deck('Board'), {}, 0, { workspaceId: annWs })
      await join(db, ann, annWs, bob, 'editor')
      expect(await db.putDeck(bob.id, d, 'Board', deck('Moved?'), {}, 1, { workspaceId: bobWs })).toEqual({ rev: 2 })
      expect((await db.listDecks(ann.id, annWs)).map((x) => x.id)).toEqual([d])
      expect(await db.listDecks(bob.id, bobWs)).toEqual([])
    })

    it('invites', async () => {
      const db = await make(), { ann, bob, cy } = people()
      const ws = await seedUser(db, ann), now = Date.now()
      expect(await db.addInvite(ann.id, ws, bob.email, 'editor', `t_bob_${ws}`, now + DAY)).toBe('ok')
      expect(await db.addInvite(ann.id, ws, bob.email.toUpperCase(), 'viewer', `t_bob2_${ws}`, now + DAY)).toBe('ok')
      expect(await db.acceptInvite(cy, `t_bob_${ws}`, now)).toEqual({ wrongEmail: bob.email })
      expect(await db.acceptInvite(bob, `t_bob_${ws}`, now)).toEqual({ workspaceId: ws, role: 'editor' })
      // Accepting uses the invite up, and the other one to that email with it.
      expect(await db.acceptInvite(bob, `t_bob_${ws}`, now)).toBe('gone')
      expect(await db.acceptInvite(bob, `t_bob2_${ws}`, now)).toBe('gone')
      expect((await db.listMembers(ann.id, ws))?.map((m) => [m.userId, m.role, m.personal])).toEqual([[ann.id, 'owner', true], [bob.id, 'editor', false]])
      // A member gets no invite: their role changes in the list.
      expect(await db.addInvite(ann.id, ws, bob.email, 'owner', `t_bob3_${ws}`, now + DAY)).toBe('member')

      expect(await db.addInvite(ann.id, ws, cy.email, 'viewer', `t_old_${ws}`, now - 1)).toBe('ok')
      expect(await db.acceptInvite(cy, `t_old_${ws}`, now)).toBe('gone')
      expect(await db.addInvite(ann.id, ws, cy.email, 'viewer', `t_cy_${ws}`, now + DAY)).toBe('ok')
      // Open invites only: not the expired one.
      expect((await db.listInvites(ann.id, ws))?.map((i) => i.token)).toEqual([`t_cy_${ws}`])
      expect(await db.revokeInvite(ann.id, ws, `t_cy_${ws}`)).toBe(true)
      expect(await db.acceptInvite(cy, `t_cy_${ws}`, now)).toBe('gone')
      expect(await db.acceptInvite(cy, `t_none_${ws}`, now)).toBe('gone')

      // Only an owner manages invites.
      expect(await db.addInvite(bob.id, ws, cy.email, 'owner', `t_bobs_${ws}`, now + DAY)).toBe('denied')
      expect(await db.listInvites(bob.id, ws)).toBeNull()
      expect(await db.revokeInvite(bob.id, ws, `t_old_${ws}`)).toBe(false)
    })

    it('an old invite never hands back a role after a demotion or a removal', async () => {
      const db = await make(), { ann, bob } = people()
      const ws = await seedUser(db, ann), now = Date.now()
      await db.addInvite(ann.id, ws, bob.email, 'editor', `t_back_${ws}`, now + DAY)
      await db.acceptInvite(bob, `t_back_${ws}`, now)
      expect(await db.setRole(ann.id, ws, bob.id, 'viewer')).toBe('ok')
      expect(await db.acceptInvite(bob, `t_back_${ws}`, now)).toBe('gone')
      expect((await db.listMembers(ann.id, ws))?.find((m) => m.userId === bob.id)?.role).toBe('viewer')
      expect(await db.setRole(ann.id, ws, bob.id, null)).toBe('ok')
      expect(await db.acceptInvite(bob, `t_back_${ws}`, now)).toBe('gone')
      expect(await db.listMembers(bob.id, ws)).toBeNull()
    })

    it('no one changes the owner of a personal workspace', async () => {
      const db = await make(), { ann, cy } = people()
      const ws = await seedUser(db, ann)
      await join(db, ann, ws, cy, 'owner')
      expect(await db.setRole(cy.id, ws, ann.id, 'viewer')).toBe('denied')
      expect(await db.setRole(cy.id, ws, ann.id, null)).toBe('denied')
      expect(await db.setRole(ann.id, ws, ann.id, 'editor')).toBe('denied')
      expect(await db.setRole(ann.id, ws, ann.id, 'owner')).toBe('ok')
      expect((await db.listMembers(ann.id, ws))?.find((m) => m.userId === ann.id)?.role).toBe('owner')
      expect(await db.setRole(ann.id, ws, cy.id, 'editor')).toBe('ok')
    })

    it('two owners stepping down at once leave one owner', async () => {
      const db = await make(), { ann, bob } = people()
      const ws = await db.createWorkspace(ann.id, 'Acme')
      await join(db, ann, ws, bob, 'owner')
      const both = await Promise.all([db.setRole(ann.id, ws, ann.id, 'editor'), db.setRole(bob.id, ws, bob.id, 'editor')])
      expect(both.sort()).toEqual(['last_owner', 'ok'])
      expect((await db.listMembers(ann.id, ws))?.filter((m) => m.role === 'owner')).toHaveLength(1)
    })

    it('the last owner stays', async () => {
      const db = await make(), { ann, bob } = people()
      const ws = await db.createWorkspace(ann.id, 'Acme')
      await join(db, ann, ws, bob, 'editor')
      expect(await db.setRole(ann.id, ws, ann.id, 'editor')).toBe('last_owner')
      expect(await db.setRole(ann.id, ws, ann.id, null)).toBe('last_owner')
      expect(await db.setRole(bob.id, ws, bob.id, 'owner')).toBe('denied')
      expect(await db.setRole(ann.id, ws, bob.id, 'owner')).toBe('ok')
      expect(await db.setRole(ann.id, ws, ann.id, 'editor')).toBe('ok')
      expect(await db.setRole(ann.id, ws, ann.id, null)).toBe('ok')
      expect((await db.listMembers(bob.id, ws))?.map((m) => [m.userId, m.role])).toEqual([[bob.id, 'owner']])
    })

    it('workspaces: create, rename, most recently used first', async () => {
      const db = await make(), { ann, bob } = people()
      const mine = await seedUser(db, ann), acme = await db.createWorkspace(ann.id, 'Acme')
      await db.touchWorkspace(ann.id, mine)
      await db.touchWorkspace(ann.id, acme)
      expect((await db.listWorkspaces(ann.id)).map((w) => [w.name, w.role, w.personal])).toEqual([['Acme', 'owner', false], ['Ann’s workspace', 'owner', true]])
      expect(await db.renameWorkspace(ann.id, acme, 'Acme Corp')).toBe(true)
      await join(db, ann, acme, bob, 'editor')
      expect(await db.renameWorkspace(bob.id, acme, 'Bob Corp')).toBe(false)
      expect((await db.listWorkspaces(bob.id)).map((w) => [w.name, w.role, w.members])).toEqual([['Acme Corp', 'editor', 2]])
    })

    it('docs follow the same rules', async () => {
      const db = await make(), { ann, bob, cy, id } = people(), doc = id('doc')
      const ws = await seedUser(db, ann)
      expect(await db.putDoc(ann.id, doc, 'Memo', '# Memo', 0, ws)).toEqual({ rev: 1 })
      await join(db, ann, ws, bob, 'viewer')
      await seedUser(db, cy)
      expect(await db.listDocs(bob.id, ws)).toMatchObject([{ id: doc, name: 'Memo', workspaceId: ws }])
      expect((await db.getDoc(bob.id, doc))?.text).toBe('# Memo')
      expect(await db.putDoc(bob.id, doc, 'Memo', '# Bob', 1)).toBe('foreign')
      expect(await db.deleteDoc(bob.id, doc)).toBe(false)
      expect(await db.listDocs(cy.id, ws)).toEqual([])
      expect(await db.getDoc(cy.id, doc)).toBeNull()
      expect(await db.putDoc(cy.id, doc, 'Memo', '# Cy', 1)).toBe('foreign')
      expect(await db.putDoc(ann.id, doc, 'Memo', '# Memo 2', 0)).toBe('conflict')
      expect(await db.putDoc(ann.id, doc, 'Memo', '# Memo 2', 1)).toEqual({ rev: 2 })
      expect(await db.deleteDoc(ann.id, doc)).toBe(true)
      expect(await db.getDoc(ann.id, doc)).toBeNull()
    })

    it('roadmap storage: create, writes, changes, body and delete', async () => {
      const db = await make(), { ann, bob, cy, id } = people()
      const ws = await seedUser(db, ann)
      const rm = id('rm'), i1 = id('i'), i2 = id('i'), child = id('i')
      expect(await db.createRoadmap(ann.id, { id: rm, name: 'Plan', prefix: 'PLN', workspaceId: ws })).toBe('ok')
      const loaded = await db.getRoadmap(ann.id, rm)
      expect(loaded?.issues).toEqual([])
      expect(loaded?.members.map((m) => [m.id, m.name, m.email])).toEqual([[ann.id, ann.name, ann.email]])
      await join(db, ann, ws, cy, 'viewer')
      expect(await db.writeRoadmap(cy.id, rm, { op: 'create', issues: [{ id: i1, parentId: null, title: 'One' }] }, 'app')).toBe(NO_EDIT)
      expect(await db.getRoadmap(bob.id, rm)).toBeNull()
      expect(await db.writeRoadmap(bob.id, rm, { op: 'create', issues: [{ id: i1, parentId: null, title: 'One' }] }, 'app')).toBe('foreign')
      expect(await db.writeRoadmap(ann.id, rm, { op: 'create', issues: [{ id: i1, parentId: null, title: 'One' }] }, 'app')).toMatchObject({ seq: expect.any(Number) })
      await join(db, ann, ws, bob, 'editor')
      const [a, b] = await Promise.all([
        db.writeRoadmap(ann.id, rm, { op: 'set', ids: [i1], props: { title: 'Alpha' } }, 'a'),
        db.writeRoadmap(bob.id, rm, { op: 'set', ids: [i1], props: { status: 'done' } }, 'b'),
      ])
      expect(a).toMatchObject({ seq: expect.any(Number) })
      expect(b).toMatchObject({ seq: expect.any(Number) })
      const after = await db.getRoadmap(ann.id, rm)
      expect(after?.issues.find((x) => x.id === i1)).toMatchObject({ title: 'Alpha', status: 'done' })
      const since = (a as { seq: number }).seq
      await db.writeRoadmap(ann.id, rm, { op: 'create', issues: [{ id: i2, parentId: null, title: 'Two' }] }, 'app')
      const delta = await db.roadmapChanges(ann.id, rm, since)
      expect(delta?.issues.map((x) => x.id).sort()).toEqual([i1, i2].sort())
      expect(delta?.issues.find((x) => x.id === i1)?.title).toBe('Alpha')
      expect(delta?.issues.some((x) => x.id === i2)).toBe(true)
      await db.writeRoadmap(ann.id, rm, { op: 'create', issues: [{ id: child, parentId: i1, title: 'Child' }] }, 'app')
      expect(await db.writeRoadmap(ann.id, rm, { op: 'move', id: i1, parentId: child }, 'app')).toBe(ISSUE_CYCLE)
      const country: FieldDef = { id: 'f1', name: 'Country', type: 'choice', options: [{ id: 'uk', name: 'UK' }] }
      await db.writeRoadmap(ann.id, rm, { op: 'roadmap', fields: [country] }, 'app')
      await db.writeRoadmap(ann.id, rm, { op: 'set', ids: [i1, i2], props: { fields: { f1: 'uk' } } }, 'app')
      await db.writeRoadmap(ann.id, rm, { op: 'roadmap', fields: [] }, 'app')
      expect((await db.getRoadmap(ann.id, rm))?.issues.every((x) => !('f1' in x.fields))).toBe(true)
      const detail = await db.getIssueDetail(ann.id, rm, i1)
      expect(detail?.bodyRev).toBe(0)
      expect(await db.putIssueBody(ann.id, rm, i1, '# Hello', 0, 'Claude Code')).toMatchObject({ bodyRev: 1, seq: expect.any(Number) })
      expect(await db.putIssueBody(ann.id, rm, i1, '# Stale', 0, 'app')).toBe('conflict')
      await db.addIssueComment(ann.id, rm, i1, { id: 'c_x', by: ann.id, text: 'Hi', at: 1 }, 'Cursor')
      // Each event names the client that wrote it.
      const by = (await db.getIssueDetail(ann.id, rm, i1))?.events.map((e) => [e.what, e.byClient])
      expect(by).toEqual(expect.arrayContaining([['set', 'Claude Code'], ['commented', 'Cursor']]))
      expect(await db.deleteRoadmap(ann.id, rm)).toBe(true)
      expect(await db.getRoadmap(ann.id, rm)).toBeNull()
      expect(await db.getIssueDetail(ann.id, rm, i1)).toBeNull()
      expect(await db.roadmapChanges(ann.id, rm, 0)).toBeNull()
    })

    it('a roadmap reads back as a table with every built-in, the default layout and no pivots, and keeps settings written', async () => {
      const db = await make(), { ann, id } = people()
      const ws = await seedUser(db, ann)
      const rm = id('rm')
      await db.createRoadmap(ann.id, { id: rm, name: 'Plan', prefix: 'PLN', workspaceId: ws })
      const fresh = (await db.getRoadmap(ann.id, rm))?.roadmap
      expect(fresh?.builtins).toEqual(['status', 'assignee', 'start', 'due', 'sprint', 'subrows'])
      expect(fresh?.layout).toEqual({ columns: [{ id: 'assignee' }, { id: 'start' }, { id: 'due' }, { id: 'sprint' }], title: 'Title', keys: true })
      expect(fresh?.pivots).toEqual([])
      const stage: FieldDef = { id: 'f_stage', name: 'Stage', type: 'choice', options: [{ id: 'intro', name: 'Intro' }] }
      await db.writeRoadmap(ann.id, rm, { op: 'roadmap', fields: [stage], builtins: ['assignee'] }, 'app')
      await db.writeRoadmap(ann.id, rm, { op: 'roadmap', layout: { columns: [{ id: 'f_stage', width: 180 }, { id: 'assignee' }], title: 'Name', keys: false } }, 'app')
      const saved = (await db.getRoadmap(ann.id, rm))?.roadmap
      expect(saved?.builtins).toEqual(['assignee'])
      expect(saved?.layout).toEqual({ columns: [{ id: 'f_stage', width: 180 }, { id: 'assignee' }], title: 'Name', keys: false })
      expect((await db.roadmapChanges(ann.id, rm, 0))?.roadmap?.layout.title).toBe('Name')
    })

    it('lists a workspace’s roadmaps and events since a time', async () => {
      const db = await make(), { ann, cy, id } = people()
      const ws = await seedUser(db, ann)
      const rm = id('rm'), before = Date.now()
      expect(await db.createRoadmap(ann.id, { id: rm, name: 'Plan', prefix: 'PLN', workspaceId: ws })).toBe('ok')
      expect(await db.listRoadmaps(ann.id, ws)).toMatchObject([{ id: rm, name: 'Plan', prefix: 'PLN', parent: null }])
      await join(db, ann, ws, cy, 'viewer')
      expect(await db.listRoadmaps(cy.id, ws)).toMatchObject([{ id: rm }])
      expect(await db.listRoadmaps(ann.id, id('ws'))).toEqual([])
      const i1 = id('i')
      await db.writeRoadmap(ann.id, rm, { op: 'create', issues: [{ id: i1, parentId: null, title: 'One' }] }, 'Claude Code')
      const ev = await db.roadmapEventsSince(ann.id, rm, before)
      expect(ev?.find((e) => e.what === 'created')).toMatchObject({ issueId: i1, byClient: 'Claude Code' })
      expect(await db.roadmapEventsSince(ann.id, rm, Date.now() + 60_000)).toEqual([])
      expect(await db.roadmapEventsSince(id('u'), rm, 0)).toBeNull()
    })

    it('duplicate copies issue body and leaves comments empty', async () => {
      const db = await make(), { ann, id } = people()
      const ws = await seedUser(db, ann)
      const rm = id('rm'), i1 = id('i'), i2 = id('i'), c1 = id('c')
      await db.createRoadmap(ann.id, { id: rm, name: 'Plan', prefix: 'PLN', workspaceId: ws })
      await db.writeRoadmap(ann.id, rm, { op: 'create', issues: [{ id: i1, parentId: null, title: 'Source' }] }, 'app')
      expect(await db.putIssueBody(ann.id, rm, i1, '# Brief', 0, 'app')).toMatchObject({ bodyRev: 1 })
      await db.addIssueComment(ann.id, rm, i1, { id: c1, by: ann.id, text: 'Note', at: 1 }, 'app')
      expect(await db.writeRoadmap(ann.id, rm, { op: 'duplicate', copies: [{ id: i2, sourceId: i1 }] }, 'app')).toMatchObject({ seq: expect.any(Number) })
      expect(await db.getIssueDetail(ann.id, rm, i2)).toMatchObject({ body: '# Brief', bodyRev: 0, comments: [] })
      expect((await db.getIssueDetail(ann.id, rm, i1))?.comments).toHaveLength(1)
    })

    it('a property, a body and a comment written at once all land, each under its own seq', async () => {
      const db = await make(), { ann, bob, id } = people()
      const ws = await seedUser(db, ann)
      const rm = id('rm'), i1 = id('i')
      await db.createRoadmap(ann.id, { id: rm, name: 'Plan', prefix: 'PLN', workspaceId: ws })
      await join(db, ann, ws, bob, 'editor')
      const made = await db.writeRoadmap(ann.id, rm, { op: 'create', issues: [{ id: i1, parentId: null, title: 'One' }] }, 'app')
      const s0 = (made as { seq: number }).seq
      const [set, body, comments] = await Promise.all([
        db.writeRoadmap(bob.id, rm, { op: 'set', ids: [i1], props: { status: 'in_progress' } }, 'b'),
        db.putIssueBody(ann.id, rm, i1, '# Plan', 0, 'app'),
        db.addIssueComment(ann.id, rm, i1, { id: id('c'), by: ann.id, text: 'Looks right', at: 1 }, 'app'),
      ])
      expect(set).toMatchObject({ seq: expect.any(Number) })
      expect(body).toMatchObject({ bodyRev: 1 })
      expect(comments).toHaveLength(1)
      const delta = await db.roadmapChanges(ann.id, rm, s0)
      expect(delta?.seq).toBe(s0 + 3)
      expect(delta?.issues.find((x) => x.id === i1)).toMatchObject({ status: 'in_progress', bodyRev: 1 })
      const detail = await db.getIssueDetail(ann.id, rm, i1)
      expect(detail).toMatchObject({ body: '# Plan', bodyRev: 1, comments: [{ text: 'Looks right' }] })
      expect(detail?.events.map((e) => e.what).sort()).toEqual(['commented', 'created', 'set', 'set'])
    })

    it('a roadmap is a page: listed, nested under, counted, cyclable, and deleted with its subpages', async () => {
      const db = await make(), { ann, id } = people(), rm = id('rm'), doc = id('doc')
      const ws = await seedUser(db, ann)
      expect(await db.createRoadmap(ann.id, { id: rm, name: 'Plan', prefix: 'PLN', workspaceId: ws })).toBe('ok')
      expect((await db.listPages(ann.id, ws)).find((p) => p.id === rm)).toMatchObject({ kind: 'roadmap', slides: null, parent: null })
      await db.putDoc(ann.id, doc, 'Memo', '# M', 0, ws, { kind: 'roadmap', id: rm })
      expect(await db.countSubpages(ann.id, { kind: 'roadmap', id: rm })).toBe(1)
      const pages = await db.listPages(ann.id, ws)
      expect(canMove(pages, { kind: 'roadmap', id: rm }, { kind: 'doc', id: doc })).toBe('A page can’t go inside itself or its subpages.')
      expect(await db.movePage(ann.id, { kind: 'roadmap', id: rm }, { parent: { kind: 'doc', id: doc } })).toBe('A page can’t go inside itself or its subpages.')
      expect(await db.deleteRoadmap(ann.id, rm)).toBe(true)
      expect((await db.listPages(ann.id, ws)).map((p) => p.id)).toEqual([])
      expect(await db.getDoc(ann.id, doc)).toBeNull()
    })

    it('pages nest: a deck under a doc and a doc under a deck, each added last among its siblings, listed with parent and key', async () => {
      const db = await make(), { ann, id } = people(), memo = id('doc'), board = id('d'), appendix = id('doc'), second = id('doc')
      const ws = await seedUser(db, ann)
      expect(await db.putDoc(ann.id, memo, 'Memo', '# Memo', 0, ws)).toEqual({ rev: 1 })
      expect(await db.putDeck(ann.id, board, 'Board', deck('B'), {}, 0, { workspaceId: ws, parent: { kind: 'doc', id: memo } })).toEqual({ rev: 1 })
      expect(await db.putDoc(ann.id, appendix, 'Appendix', '# A', 0, undefined, { kind: 'deck', id: board })).toEqual({ rev: 1 }) // the parent names the workspace
      expect(await db.putDoc(ann.id, second, 'Second', '# S', 0, ws)).toEqual({ rev: 1 })
      const pages = await db.listPages(ann.id, ws)
      const by = (idd: string) => { const p = pages.find((x) => x.id === idd); if (!p) throw new Error(`no page ${idd}`); return p }
      expect(by(memo)).toMatchObject({ kind: 'doc', parent: null, slides: null })
      expect(by(board)).toMatchObject({ kind: 'deck', parent: { kind: 'doc', id: memo }, slides: 1 })
      expect(by(appendix)).toMatchObject({ kind: 'doc', parent: { kind: 'deck', id: board } })
      expect((by(memo).sortKey ?? '') < (by(second).sortKey ?? '')).toBe(true) // second went to the bottom of the top level
      expect((await db.listDecks(ann.id, ws))[0]).toMatchObject({ parent: { kind: 'doc', id: memo } })
      expect((await db.listDocs(ann.id, ws)).find((d) => d.id === appendix)).toMatchObject({ parent: { kind: 'deck', id: board } })
      // A later save never moves a page.
      expect(await db.putDoc(ann.id, appendix, 'Appendix 2', '# A2', 1, undefined, { kind: 'doc', id: memo })).toEqual({ rev: 2 })
      expect((await db.listPages(ann.id, ws)).find((p) => p.id === appendix)).toMatchObject({ parent: { kind: 'deck', id: board } })
    })

    it('a new page is refused under a parent that is missing, in another workspace, unreadable or too deep', async () => {
      const db = await make(), { ann, bob, cy, id } = people()
      const ws = await seedUser(db, ann), other = await seedUser(db, cy)
      const elsewhere = id('doc')
      await db.putDoc(cy.id, elsewhere, 'Theirs', '# T', 0, other)
      expect(await db.putDoc(ann.id, id('doc'), 'X', '# X', 0, ws, { kind: 'doc', id: 'nope' })).toEqual({ refused: 'No such page.' })
      expect(await db.putDoc(ann.id, id('doc'), 'X', '# X', 0, ws, { kind: 'doc', id: elsewhere })).toEqual({ refused: 'No such page.' })
      expect(await db.putDoc(ann.id, id('doc'), 'X', '# X', 0, ws, { kind: 'deck', id: elsewhere })).toEqual({ refused: 'No such page.' }) // right id, wrong kind
      let parent: { kind: 'doc'; id: string } | undefined, first = ''
      for (let level = 1; level <= 6; level++) {
        const doc = id('doc')
        expect(await db.putDoc(ann.id, doc, `L${level}`, '# L', 0, ws, parent)).toEqual({ rev: 1 })
        parent = { kind: 'doc', id: doc }
        first ||= doc
      }
      expect(await db.putDoc(ann.id, id('doc'), 'L7', '# L', 0, ws, parent)).toEqual({ refused: 'Pages nest 6 levels deep at most.' })
      await join(db, ann, ws, bob, 'viewer')
      expect(await db.putDoc(bob.id, id('doc'), 'V', '# V', 0, ws, { kind: 'doc', id: first })).toBe('foreign')
      expect(await db.listPages(cy.id, ws)).toEqual([])
    })

    describe('moving pages', () => {
      const put = (db: Db, u: SeedUser, ws: string, idd: string, parent?: { kind: 'doc' | 'deck'; id: string }) => db.putDoc(u.id, idd, idd, `# ${idd}`, 0, ws, parent)
      const order = async (db: Db, u: SeedUser, ws: string, parent: { kind: 'doc' | 'deck'; id: string } | null) =>
        (await db.listPages(u.id, ws)).filter((p) => (p.parent?.id ?? null) === (parent?.id ?? null)).sort((a, b) => ((a.sortKey ?? '') < (b.sortKey ?? '') ? -1 : 1)).map((p) => p.id)

      it('re-parents, orders among siblings across kinds, and leaves the page’s revision, version and time alone', async () => {
        const db = await make(), { ann, id } = people(), a = id('doc'), b = id('doc'), c = id('doc'), board = id('d')
        const ws = await seedUser(db, ann)
        for (const x of [a, b, c]) await put(db, ann, ws, x)
        await db.putDeck(ann.id, board, 'Board', deck('B'), {}, 0, { workspaceId: ws })
        await db.writeDocVersion(ann.id, b, docVersion(1))
        const before = await db.getDoc(ann.id, b)
        expect(await db.movePage(ann.id, { kind: 'doc', id: b }, { parent: { kind: 'doc', id: a } })).toBe('ok')
        expect(await db.movePage(ann.id, { kind: 'deck', id: board }, { parent: { kind: 'doc', id: a } })).toBe('ok')
        expect(await order(db, ann, ws, { kind: 'doc', id: a })).toEqual([b, board])
        expect(await db.movePage(ann.id, { kind: 'deck', id: board }, { parent: { kind: 'doc', id: a }, before: { kind: 'doc', id: b } })).toBe('ok')
        expect(await order(db, ann, ws, { kind: 'doc', id: a })).toEqual([board, b])
        expect(await db.movePage(ann.id, { kind: 'doc', id: c }, { parent: { kind: 'doc', id: a }, after: { kind: 'deck', id: board } })).toBe('ok')
        expect(await order(db, ann, ws, { kind: 'doc', id: a })).toEqual([board, c, b])
        expect(await db.movePage(ann.id, { kind: 'doc', id: b }, { parent: null })).toBe('ok')
        expect(await order(db, ann, ws, null)).toEqual([a, b])
        const after = await db.getDoc(ann.id, b)
        expect(after).toEqual(before) // same rev, same time
        expect(await db.listDocVersions(ann.id, b)).toHaveLength(1)
        expect(await db.putDoc(ann.id, b, b, '# again', before?.rev ?? 0, ws)).toEqual({ rev: 2 }) // another writer’s save from the old rev still lands
      })

      it('refuses a cycle, a seventh level (counting the subtree moved) and a neighbour from another parent', async () => {
        const db = await make(), { ann, id } = people()
        const ws = await seedUser(db, ann), ids: string[] = []
        let parent: { kind: 'doc'; id: string } | undefined
        for (let i = 0; i < 4; i++) { const x = id('doc'); await put(db, ann, ws, x, parent); ids.push(x); parent = { kind: 'doc', id: x } }
        const [p0, p1, , p3] = ids, deep = id('doc'), sub = id('doc'), sub2 = id('doc'), loose = id('doc')
        const CYCLE = 'A page can’t go inside itself or its subpages.'
        expect(await db.movePage(ann.id, { kind: 'doc', id: p0 }, { parent: { kind: 'doc', id: p0 } })).toBe(CYCLE)
        expect(await db.movePage(ann.id, { kind: 'doc', id: p0 }, { parent: { kind: 'doc', id: p3 } })).toBe(CYCLE)
        expect(await db.movePage(ann.id, { kind: 'doc', id: p1 }, { parent: { kind: 'doc', id: p3 } })).toBe(CYCLE)
        await put(db, ann, ws, deep); await put(db, ann, ws, sub, { kind: 'doc', id: deep }); await put(db, ann, ws, sub2, { kind: 'doc', id: sub })
        // p3 is at level 4; a 3-level subtree under it would end at level 7.
        expect(await db.movePage(ann.id, { kind: 'doc', id: deep }, { parent: { kind: 'doc', id: p3 } })).toBe('Pages nest 6 levels deep at most.')
        expect(await db.movePage(ann.id, { kind: 'doc', id: sub }, { parent: { kind: 'doc', id: p3 } })).toBe('ok') // two levels end at level 6
        await put(db, ann, ws, loose)
        expect(await db.movePage(ann.id, { kind: 'doc', id: loose }, { parent: { kind: 'doc', id: p0 }, after: { kind: 'doc', id: p3 } })).toBe('No such page.')
        expect(await db.movePage(ann.id, { kind: 'doc', id: loose }, { parent: { kind: 'doc', id: 'nope' } })).toBe('No such page.')
      })

      it('a viewer can’t move, a stranger sees no such page, and a parent in another workspace is no such page', async () => {
        const db = await make(), { ann, bob, cy, id } = people(), a = id('doc'), b = id('doc'), theirs = id('doc')
        const ws = await seedUser(db, ann), other = await seedUser(db, cy)
        await put(db, ann, ws, a); await put(db, ann, ws, b); await put(db, cy, other, theirs)
        await join(db, ann, ws, bob, 'viewer')
        expect(await db.movePage(bob.id, { kind: 'doc', id: b }, { parent: { kind: 'doc', id: a } })).toBe('You can view this workspace, not change it.')
        expect(await db.movePage(cy.id, { kind: 'doc', id: b }, { parent: null })).toBe('foreign')
        expect(await db.movePage(ann.id, { kind: 'doc', id: b }, { parent: { kind: 'doc', id: theirs } })).toBe('No such page.')
        expect(await db.movePage(ann.id, { kind: 'doc', id: 'nope' }, { parent: null })).toBe('foreign')
        expect((await db.listPages(ann.id, ws)).find((p) => p.id === b)?.parent).toBeNull()
      })
    })

    it('deleting a page deletes the pages below it with their versions and blobs; a viewer deletes nothing; the count says how many', async () => {
      const db = await make(), { ann, bob, cy, id } = people(), root = id('doc'), kid = id('d'), grandkid = id('doc'), sibling = id('doc'), top = id('doc')
      const ws = await seedUser(db, ann)
      await db.putDoc(ann.id, top, 'Top', '# Top', 0, ws)
      await db.putDoc(ann.id, root, 'Root', '# Root', 0, ws, { kind: 'doc', id: top })
      await db.putDeck(ann.id, kid, 'Kid', deck('K'), {}, 0, { workspaceId: ws, parent: { kind: 'doc', id: root } })
      await db.putDoc(ann.id, grandkid, 'Grandkid', '# G', 0, ws, { kind: 'deck', id: kid })
      await db.putDoc(ann.id, sibling, 'Sibling', '# S', 0, ws, { kind: 'doc', id: top })
      await db.writeVersion(ann.id, kid, version(1)); await db.writeDocVersion(ann.id, grandkid, docVersion(1))
      await join(db, ann, ws, bob, 'viewer'); await seedUser(db, cy)
      expect(await db.countSubpages(ann.id, { kind: 'doc', id: root })).toBe(2)
      expect(await db.countSubpages(bob.id, { kind: 'doc', id: top })).toBe(4)
      expect(await db.countSubpages(ann.id, { kind: 'doc', id: grandkid })).toBe(0)
      expect(await db.countSubpages(cy.id, { kind: 'doc', id: root })).toBeNull()
      expect(await db.countSubpages(ann.id, { kind: 'doc', id: 'nope' })).toBeNull()
      expect(await db.deleteDoc(bob.id, root)).toBe(false)
      expect(await db.deleteDoc(cy.id, root)).toBe(false)
      expect((await db.listPages(ann.id, ws)).map((p) => p.id).sort()).toEqual([top, root, kid, grandkid, sibling].sort())
      expect(await db.deleteDoc(ann.id, root)).toBe(true)
      expect((await db.listPages(ann.id, ws)).map((p) => p.id).sort()).toEqual([top, sibling].sort()) // the parent and the sibling stay
      expect(await db.getDeck(ann.id, kid)).toBeNull()
      expect(await db.getDoc(ann.id, grandkid)).toBeNull()
      expect(await db.listVersions(ann.id, kid)).toEqual([])
      expect(await db.listDocVersions(ann.id, grandkid)).toEqual([])
      expect(await db.deleteDoc(ann.id, root)).toBe(false)
    })

    it('deleting a deck deletes its subpages too, and a page without children is deleted alone', async () => {
      const db = await make(), { ann, id } = people(), board = id('d'), memo = id('doc'), other = id('doc')
      const ws = await seedUser(db, ann)
      await db.putDeck(ann.id, board, 'Board', deck('B'), {}, 0, { workspaceId: ws })
      await db.putDoc(ann.id, memo, 'Memo', '# M', 0, ws, { kind: 'deck', id: board })
      await db.putDoc(ann.id, other, 'Other', '# O', 0, ws)
      expect(await db.deleteDeck(ann.id, board)).toBe(true)
      expect((await db.listPages(ann.id, ws)).map((p) => p.id)).toEqual([other])
      expect(await db.deleteDoc(ann.id, other)).toBe(true)
      expect(await db.listPages(ann.id, ws)).toEqual([])
    })

    it('doc versions follow the doc: members read them, editors write them, deleting the doc clears them', async () => {
      const db = await make(), { ann, bob, cy, id } = people(), doc = id('doc')
      const ws = await seedUser(db, ann)
      await db.putDoc(ann.id, doc, 'Memo', '# Memo', 0, ws)
      await join(db, ann, ws, bob, 'viewer')
      await seedUser(db, cy)
      await db.writeDocVersion(ann.id, doc, docVersion(1))
      await db.writeDocVersion(bob.id, doc, docVersion(2)) // a viewer writes nothing
      await db.writeDocVersion(cy.id, doc, docVersion(3))
      expect(await db.listDocVersions(ann.id, doc)).toMatchObject([{ n: 1, rev: 1, by: 'Ann', tree: { title: 'Memo', blocks: ['h1'] } }])
      expect(await db.listDocVersions(bob.id, doc)).toHaveLength(1)
      expect(await db.listDocVersions(cy.id, doc)).toEqual([])
      expect(await db.docVersionHead(bob.id, doc)).toMatchObject({ n: 1, key: 'k1', hashes: ['h1'] })
      expect(await db.docBlobs(bob.id, doc, ['h1', 'nope'])).toEqual([{ hash: 'h1', block: { type: 'paragraph', text: 'Hello' } }])
      expect(await db.docBlobs(cy.id, doc, ['h1'])).toEqual([])
      await db.writeDocVersion(ann.id, doc, { ...docVersion(2), replace: 1 })
      expect(await db.listDocVersions(ann.id, doc)).toMatchObject([{ n: 1, rev: 2 }])
      expect(await db.deleteDoc(ann.id, doc)).toBe(true)
      expect(await db.listDocVersions(ann.id, doc)).toEqual([])
      expect(await db.docBlobs(ann.id, doc, ['h1'])).toEqual([])
    })

    it('doc presence and revision: editors set it, members read it', async () => {
      const db = await make(), { ann, bob, cy, id } = people(), doc = id('doc')
      const ws = await seedUser(db, ann)
      await db.putDoc(ann.id, doc, 'Memo', '# Memo', 0, ws)
      await join(db, ann, ws, bob, 'viewer')
      await seedUser(db, cy)
      expect(await db.setDocPresence(ann.id, doc, { editing: { by: 'Ann', until: 99 } })).toBe(true)
      expect(await db.setDocPresence(bob.id, doc, { editing: { by: 'Bob', until: 99 } })).toBe(false)
      expect(await db.setDocPresence(cy.id, doc, {})).toBe(false)
      expect(await db.getDocMeta(bob.id, doc)).toEqual({ rev: 1, presence: { editing: { by: 'Ann', until: 99 } }, role: 'viewer' })
      expect(await db.getDocMeta(cy.id, doc)).toBeNull()
    })

    it('doc comments: viewers add, editors and authors resolve, authors remove, strangers get foreign', async () => {
      const db = await make(), { ann, bob, cy, id } = people(), doc = id('doc')
      const ws = await seedUser(db, ann)
      await db.putDoc(ann.id, doc, 'Memo', '# Memo', 0, ws)
      await join(db, ann, ws, bob, 'viewer')
      await seedUser(db, cy)
      const ctx = (n: number, by: string) => ({ id: `c_${n}`, by, now: 1000 + n })
      const made = await db.docComment(bob.id, doc, { add: { text: 'Check this', anchor: 'intro', quote: 'the words' } }, ctx(1, 'Bob'))
      expect(made).toMatchObject([{ id: 'c_1', anchor: 'intro', text: 'Check this', by: 'Bob', at: 1001, quote: 'the words', userId: bob.id }])
      expect(await db.docComment(cy.id, doc, { add: { text: 'Hi', anchor: 'intro' } }, ctx(2, 'Cy'))).toBe('foreign')
      expect(await db.docComments(cy.id, doc)).toBeNull()
      await db.docComment(ann.id, doc, { add: { text: 'Mine', anchor: 'intro' } }, ctx(3, 'Ann'))
      // Bob (a viewer) may not resolve Ann's, nor remove Bob's by anyone else; Ann (editor) resolves Bob's.
      expect(typeof await db.docComment(bob.id, doc, { resolve: { id: 'c_3' } }, ctx(4, 'Bob'))).toBe('string')
      expect(typeof await db.docComment(ann.id, doc, { remove: { id: 'c_1' } }, ctx(4, 'Ann'))).toBe('string')
      const done = await db.docComment(ann.id, doc, { resolve: { id: 'c_1', reply: 'Fixed' } }, ctx(5, 'Ann'))
      expect(done).toMatchObject([{ id: 'c_1', done: { by: 'Ann', at: 1005, reply: 'Fixed' } }, { id: 'c_3' }])
      // An author resolves their own, even a viewer.
      await db.docComment(bob.id, doc, { add: { text: 'Again', anchor: 'intro' } }, ctx(6, 'Bob'))
      expect(await db.docComment(bob.id, doc, { resolve: { id: 'c_6' } }, ctx(7, 'Bob'))).toMatchObject([{ id: 'c_1' }, { id: 'c_3' }, { id: 'c_6', done: { by: 'Bob' } }])
      expect(await db.docComment(bob.id, doc, { remove: { id: 'c_1' } }, ctx(8, 'Bob'))).toMatchObject([{ id: 'c_3' }, { id: 'c_6' }])
      expect(typeof await db.docComment(bob.id, doc, { remove: { id: 'c_nope' } }, ctx(9, 'Bob'))).toBe('string')
      expect((await db.docComments(bob.id, doc))?.map((c) => c.id)).toEqual(['c_3', 'c_6'])
    })

    it('proposals: an editor adds and dismisses; a viewer cannot add', async () => {
      const db = await make(), { ann, bob, id } = people(), doc = id('doc')
      const ws = await seedUser(db, ann)
      await db.putDoc(ann.id, doc, 'Memo', '# Memo', 0, ws)
      await join(db, ann, ws, bob, 'viewer')
      const base = { blockIds: ['intro'], mode: 'insert' as const, markdown: '- a', label: 'Split', why: 'Easier to scan', by: 'Ann', at: 1, rev: 1 }
      expect(await db.docProposal(ann.id, doc, { add: { ...base, id: 'p_1' } }, { id: 'p_1' })).toMatchObject([{ id: 'p_1', label: 'Split' }])
      expect(typeof await db.docProposal(bob.id, doc, { add: { ...base, id: 'p_2' } }, { id: 'p_2' })).toBe('string')
      expect(await db.docProposal(ann.id, doc, { dismiss: 'p_1' }, { id: 'p_x' })).toEqual([])
    })

    it('proposals: the store gives each one its id, whatever the caller sent', async () => {
      const db = await make(), { ann, id } = people(), doc = id('doc')
      const ws = await seedUser(db, ann)
      await db.putDoc(ann.id, doc, 'Memo', '# Memo', 0, ws)
      const base = { blockIds: ['intro'], mode: 'insert' as const, markdown: '- a', label: 'Split', why: 'Easier to scan', by: 'Ann', at: 1, rev: 1 }
      await db.docProposal(ann.id, doc, { add: { ...base, id: 'pending' } }, { id: 'p_a' })
      const two = await db.docProposal(ann.id, doc, { add: { ...base, id: 'pending' } }, { id: 'p_b' })
      expect(Array.isArray(two) && two.map((p) => p.id)).toEqual(['p_a', 'p_b'])
      expect(await db.docProposal(ann.id, doc, { dismiss: 'p_a' }, { id: 'p_x' })).toMatchObject([{ id: 'p_b' }])
    })

    it('a 21st pending proposal is refused', async () => {
      const db = await make(), { ann, id } = people(), doc = id('doc')
      const ws = await seedUser(db, ann)
      await db.putDoc(ann.id, doc, 'Memo', '# Memo', 0, ws)
      const base = { blockIds: ['intro'], mode: 'insert' as const, markdown: '- a', label: 'Split', why: 'Easier', by: 'Ann', at: 1, rev: 1 }
      for (let i = 0; i < 20; i++) await db.docProposal(ann.id, doc, { add: { ...base, id: `p_${i}` } }, { id: `p_${i}` })
      expect(typeof await db.docProposal(ann.id, doc, { add: { ...base, id: 'p_21' } }, { id: 'p_21' })).toBe('string')
    })
  })
}
