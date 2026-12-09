/* A group of alternatives in the doc editor (spec 003, contracts/doc-format.md): a container whose content is the shown
   alternative's blocks, ordinary and editable, and whose attributes are the shown meta and the others. Switching, Keep and
   Dismiss run the engine's pure doc ops and replace the group in one transaction, so Undo reverses each. A group whose
   shown words were all deleted counts as Dismiss: the next alternative is shown. */
import { Extension, Node, type Editor } from '@tiptap/core'
import { Fragment, Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, type EditorState, type Transaction } from '@tiptap/pm/state'
import { docAdd, docDismiss, docShow, formOf, type DocCandidate, type DocForm, type Meta } from '@/engine/alternatives'
import { flatBlocks } from '@/engine/docs/nest'
import { parseBody } from '@/engine/docs/parse'
import { fromProse, toNode, type ProseNode } from '@/engine/docs/prose'
import type { Block, DocAlt } from '@/engine/docs/types'
import { entries } from './structure'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    alternatives: {
      /** Shows that alternative in the group's place. */
      showAlternative: (groupId: string, altId: string) => ReturnType
      /** The previous (-1) or next (1) alternative, in the order they were made; stays put at either end. */
      stepAlternative: (groupId: string, dir: -1 | 1) => ReturnType
      /** The shown blocks stay; the alternatives go. */
      keepAlternatives: (groupId: string) => ReturnType
      /** Removes that alternative; the shown one is replaced by the next. One left: the group goes. */
      dismissAlternative: (groupId: string, altId: string) => ReturnType
    }
  }
}

const num = (id: string) => Number(id.slice(2)) || 0
/** Every alternative's meta in the order they were made, as "k of N" counts them. */
const alternativesOf = (shown: Meta, others: readonly DocAlt[]): Meta[] => [shown, ...others.map((o) => o.meta)].sort((a, b) => num(a.id) - num(b.id))

/** The group with this id, and where it is. */
function findGroup(doc: PMNode, groupId: string): { pos: number; node: PMNode } | null {
  let found: { pos: number; node: PMNode } | null = null
  doc.descendants((n, pos) => { if (found) return false; if (n.type.name === 'alternatives' && n.attrs.id === groupId) { found = { pos, node: n }; return false } return true })
  return found
}

let fresh = 0
/** Replaces the group with what `op` makes of the doc, as nodes, on `tr`. False when the op changes nothing. */
function replaceGroup(state: EditorState, tr: Transaction, groupId: string, op: (blocks: Block[]) => Block[] | null): boolean {
  const at = findGroup(tr.doc, groupId)
  if (!at) return false
  const head = fromProse(tr.doc.toJSON() as ProseNode), i = head.blocks.findIndex((b) => b.type === 'alternatives' && b.id === groupId)
  const next = i < 0 ? null : op(head.blocks)
  if (!next || next === head.blocks) return false
  const made = next.slice(i, i + next.length - head.blocks.length + 1)
  const nodes = made.map((b) => PMNode.fromJSON(state.schema, toNode(b, () => `alt-${++fresh}`)))
  tr.replaceWith(at.pos, at.pos + at.node.nodeSize, Fragment.fromArray(nodes))
  // The group, while it stays, stays selected: its bar stays up and the next ↑ ↓ goes on switching.
  if (made.length === 1 && made[0].type === 'alternatives') tr.setSelection(NodeSelection.create(tr.doc, at.pos))
  return true
}

const asDoc = (blocks: Block[]) => ({ title: '', blocks })
const showOp = (groupId: string, altId: string) => (blocks: Block[]) => { const d = asDoc(blocks), n = docShow(d, groupId, altId); return n === d ? null : n.blocks }
const dismissOp = (groupId: string, altId: string) => (blocks: Block[]) => { const d = asDoc(blocks), n = docDismiss(d, groupId, altId); return n === d ? null : n.blocks }

/** True when the group holds nothing but one empty paragraph: its words were all deleted. */
const emptied = (n: PMNode) => n.childCount === 1 && n.firstChild?.type.name === 'paragraph' && n.firstChild.content.size === 0

export const Alternatives = Node.create({
  name: 'alternatives', group: 'block', defining: true, isolating: true,
  // The shown alternative: any block but a section heading or another group (groups do not nest).
  content: '(paragraph | heading | bulletList | orderedList | blockquote | horizontalRule | figure)+',

  addAttributes: () => ({
    id: { default: '', rendered: false },
    shown: { default: null, rendered: false },
    others: { default: [], rendered: false },
  }),
  parseHTML: () => [{ tag: 'div.doc-alts' }],
  renderHTML: () => ['div', { class: 'doc-alts' }, 0],

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('div'), chip = document.createElement('button'), content = document.createElement('div')
      dom.className = 'doc-alts'
      chip.type = 'button'
      chip.className = 'doc-alts-chip'
      chip.contentEditable = 'false'
      content.className = 'doc-alts-body'
      dom.append(chip, content)
      const draw = (n: PMNode) => {
        const alts = alternativesOf(n.attrs.shown as Meta, n.attrs.others as DocAlt[]), k = alts.findIndex((m) => m.id === (n.attrs.shown as Meta).id) + 1
        chip.textContent = `${k}/${alts.length}`
        chip.setAttribute('aria-label', `Alternative ${k} of ${alts.length}: ${(n.attrs.shown as Meta).label}. Select to switch with the arrow keys.`)
        dom.dataset.alts = String(n.attrs.id)
      }
      draw(node)
      // The chip selects the whole group: ↑ ↓ then switch alternatives, as on a slide.
      chip.addEventListener('mousedown', (e) => {
        e.preventDefault()
        const pos = typeof getPos === 'function' ? getPos() : undefined
        if (typeof pos !== 'number') return
        editor.view.focus()
        editor.commands.setNodeSelection(pos)
      })
      return {
        dom, contentDOM: content,
        update: (n) => { if (n.type.name !== 'alternatives') return false; draw(n); return true },
        ignoreMutation: (m) => m.target === chip || chip.contains(m.target as globalThis.Node) || (m.type === 'attributes' && m.target === dom),
        stopEvent: (e) => e.target === chip,
      }
    }
  },

  addCommands() {
    return {
      showAlternative: (groupId, altId) => ({ state, tr, dispatch }) => (dispatch ? replaceGroup(state, tr, groupId, showOp(groupId, altId)) : !!findGroup(state.doc, groupId)),
      stepAlternative: (groupId, dir) => ({ state, tr, dispatch }) => {
        const at = findGroup(state.doc, groupId)
        if (!at) return false
        const alts = alternativesOf(at.node.attrs.shown as Meta, at.node.attrs.others as DocAlt[]), k = alts.findIndex((m) => m.id === (at.node.attrs.shown as Meta).id) + dir
        if (k < 0 || k >= alts.length) return false
        if (!dispatch) return true
        return replaceGroup(state, tr, groupId, showOp(groupId, alts[k].id))
      },
      keepAlternatives: (groupId) => ({ state, tr, dispatch }) => {
        const at = findGroup(state.doc, groupId)
        if (!at) return false
        if (dispatch) tr.replaceWith(at.pos, at.pos + at.node.nodeSize, at.node.content)
        return true
      },
      dismissAlternative: (groupId, altId) => ({ state, tr, dispatch }) => (dispatch ? replaceGroup(state, tr, groupId, dismissOp(groupId, altId)) : !!findGroup(state.doc, groupId)),
    }
  },

  addProseMirrorPlugins() {
    return [new Plugin({
      // Deleting every shown word counts as Dismiss of the shown alternative, in the same Undo step as the delete.
      appendTransaction: (trs, _old, state) => {
        if (!trs.some((t) => t.docChanged)) return null
        const groups: string[] = []
        state.doc.descendants((n) => { if (n.type.name === 'alternatives' && emptied(n)) groups.push(String(n.attrs.id)); return n.type.name !== 'alternatives' })
        if (!groups.length) return null
        const tr = state.tr
        for (const id of groups) {
          const at = findGroup(tr.doc, id)
          if (at) replaceGroup(state, tr, id, dismissOp(id, (at.node.attrs.shown as Meta).id))
        }
        return tr.docChanged ? tr : null
      },
    })]
  },
})

/** ↑ ↓ on a selected group switch its alternatives. Its own extension, ahead of the gap cursor, which would otherwise take ↓
    past a group that ends its section; the node keeps its default place in the schema. */
export const AlternativeKeys = Extension.create({
  name: 'alternativeKeys', priority: 1000,
  addKeyboardShortcuts() {
    const step = (dir: -1 | 1) => ({ editor }: { editor: Editor }) => {
      const s = editor.state.selection
      if (!(s instanceof NodeSelection) || s.node.type.name !== 'alternatives') return false
      editor.commands.stepAlternative(String(s.node.attrs.id), dir)
      return true
    }
    return { ArrowUp: step(-1), ArrowDown: step(1) }
  },
})

/** The group the selection is in or on, for the bar: its id, alts, the shown one, and whether the group itself is
    selected (↑ ↓ switch then). Null outside every group. */
export function groupAt(editor: Editor): { id: string; alts: Meta[]; shown: Meta; selected: boolean } | null {
  const s = editor.state.selection
  const selected = s instanceof NodeSelection && s.node.type.name === 'alternatives'
  const node = selected ? s.node
    : (() => { const $f = s.$from; for (let d = $f.depth; d > 0; d--) if ($f.node(d).type.name === 'alternatives') return $f.node(d); return null })()
  if (!node) return null
  const shown = node.attrs.shown as Meta
  return { id: String(node.attrs.id), alts: alternativesOf(shown, node.attrs.others as DocAlt[]), shown, selected }
}

/* Alternatives from the block handle (spec 003, T049a): what the block is, for makeDocAlternatives, and the alternatives it made, put in
   as a group around that block (or added to its group) in one transaction, so Undo takes them back. */

/** The block at that entry as Alternatives reads it: its blocks as shown, the forms already among its alternatives, whether a
    spare alternative is there. Null where there are none to make: a heading, a divider, text the file keeps as written. */
export function alternativesSource(editor: Editor, index: number): { node: PMNode; blocks: Block[]; have: DocForm[]; spare: boolean } | null {
  const list = entries(editor.state.doc), e = list[index]
  if (!e || e.head) return null
  const blocks = fromProse(editor.state.doc.toJSON() as ProseNode).blocks
  if (blocks.length !== list.length) return null
  const b = blocks[index]
  if (b.type === 'alternatives') {
    const metas = [b.shown, ...b.others.map((o) => o.meta)]
    return { node: e.node, blocks: b.blocks, have: [formOf(b.blocks), ...b.others.map((o) => formOf(parseBody(o.markdown).doc.blocks))], spare: metas.some((m) => m.axis === 'depth') }
  }
  if (b.type === 'heading' || b.type === 'divider' || b.type === 'raw') return null
  return { node: e.node, blocks: [b], have: [formOf([b])], spare: false }
}

/** Puts the alternatives beside the block that was `node`, selected so the bar shows them. 'gone' when that block changed
    meanwhile, 'none' when every alternative was refused; null when added. */
export function addAlternativesAt(editor: Editor, node: PMNode, candidates: DocCandidate[]): 'gone' | 'none' | null {
  const { state } = editor, list = entries(state.doc), index = list.findIndex((e) => e.node === node)
  if (index < 0) return 'gone'
  const blocks = fromProse(state.doc.toJSON() as ProseNode).blocks
  if (blocks.length !== list.length) return 'gone'
  const taken = new Set([...blocks, ...flatBlocks(blocks)].flatMap((b) => (b.type === 'alternatives' || b.type === 'heading' || b.type === 'figure' ? [b.id] : [])))
  let groupId = 'alts'
  for (let n = 2; taken.has(groupId); n++) groupId = `alts-${n}`
  const r = docAdd(asDoc(blocks), { from: index, to: index, groupId }, candidates, { by: 'Occam', trigger: 'asked', at: Date.now() })
  if (!r.added.length) return 'none'
  const at = list[index].pos, made = PMNode.fromJSON(state.schema, toNode(r.doc.blocks[index], () => `alt-${++fresh}`))
  const tr = state.tr.replaceWith(at, at + node.nodeSize, made)
  tr.setSelection(NodeSelection.create(tr.doc, at))
  editor.view.dispatch(tr)
  return null
}
