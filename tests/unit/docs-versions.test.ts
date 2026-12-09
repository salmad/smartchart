import { describe, expect, it } from 'vitest'
import { describeDocDiff, docFrom, docTree } from '../../src/engine/docs/versions'
import { DOC_STARTERS, starterDoc } from '../../src/engine/starters'
import type { Doc } from '../../src/engine/docs/types'

describe('doc versions', () => {
  it('a tree and its blobs give back each starter doc', () => {
    for (const s of DOC_STARTERS) {
      const doc = starterDoc(s), { tree, blobs } = docTree(doc)
      expect(tree.blocks).toHaveLength(doc.blocks.length)
      expect(docFrom(tree, blobs)).toEqual(doc)
    }
  })

  it('blocks with equal content share one blob', () => {
    const doc: Doc = { title: 'T', blocks: [{ type: 'paragraph', text: 'Same.' }, { type: 'divider' }, { type: 'paragraph', text: 'Same.' }] }
    const { tree, blobs } = docTree(doc)
    expect(tree.blocks[0]).toBe(tree.blocks[2])
    expect(Object.keys(blobs)).toHaveLength(2)
  })

  it('title and subtitle live in the tree; palette is not stored; a missing blob gives null', () => {
    const doc: Doc = { title: 'T', subtitle: 'S', theme: 'paper', accent: '#123456', blocks: [{ type: 'paragraph', text: 'A' }] }
    const { tree } = docTree(doc)
    expect(tree).toMatchObject({ title: 'T', subtitle: 'S' })
    expect(tree).not.toHaveProperty('theme')
    expect(docFrom(tree, {})).toBeNull()
  })
})

describe('describeDocDiff', () => {
  const tree = (...blocks: string[]) => ({ title: 'T', blocks })
  it('says edits, additions, removals and reorders in a few words', () => {
    expect(describeDocDiff(null, tree('a'))).toBe('')
    expect(describeDocDiff(tree('a', 'b'), tree('a', 'b'))).toBe('')
    expect(describeDocDiff(tree('a', 'b'), tree('a', 'c'))).toBe('Edited 1 block')
    expect(describeDocDiff(tree('a'), tree('a', 'b', 'c'))).toBe('Added 2 blocks')
    expect(describeDocDiff(tree('a', 'b', 'c'), tree('a'))).toBe('Removed 2 blocks')
    expect(describeDocDiff(tree('a', 'b'), tree('b', 'a'))).toBe('Reordered blocks')
    expect(describeDocDiff(tree('a', 'b'), { ...tree('a', 'x', 'y'), title: 'U' })).toBe('Renamed · edited 1 block · added 1 block')
  })
})

describe('alternatives in history', () => {
  const meta = (id: string, label: string) => ({ id, axis: 'form' as const, label, why: 'w', by: 'Occam', trigger: 'asked' as const, at: 1, warnings: [] })
  const doc: Doc = { title: 'T', blocks: [
    { type: 'alternatives', id: 'alt_x', shown: meta('a_2', 'Table'), blocks: [{ type: 'paragraph', text: 'Shown' }],
      others: [{ meta: meta('a_1', 'Paragraph'), markdown: 'Other' }] },
  ] }
  it('restoring a version gives back the group with its others', () => {
    const { tree, blobs } = docTree(doc)
    expect(docFrom(tree, blobs)).toEqual(doc)
  })
  it('another set of others is another version', () => {
    const g = doc.blocks[0]
    if (g.type !== 'alternatives') throw new Error('no group')
    const changed: Doc = { ...doc, blocks: [{ ...g, others: [{ ...g.others[0], markdown: 'Changed' }] }] }
    expect(docTree(changed).tree.blocks).not.toEqual(docTree(doc).tree.blocks)
  })
})
