/* The doc editor's schema: exactly what the format can hold, drawn as the read view draws it (section.doc-sec > h2 +
   div.sec-body), so doc.css and components.css apply unchanged. Every container says what the Block union says it may
   hold, and nothing the file cannot write is offered: no code marks, no hard breaks, one quote text. */
import { InputRule, Mark, markInputRule, Node, textblockTypeInputRule } from '@tiptap/core'
import { Fragment, type DOMOutputSpec } from '@tiptap/pm/model'
import { ChevronDown } from 'lucide'
import Document from '@tiptap/extension-document'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import Heading from '@tiptap/extension-heading'
import Bold from '@tiptap/extension-bold'
import Link from '@tiptap/extension-link'
import Blockquote from '@tiptap/extension-blockquote'
import HorizontalRule from '@tiptap/extension-horizontal-rule'
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list'
import { UrlPill } from './pill'

/** The format's own link addresses: http(s), or #id for a section. (LinkBox checks the same.) */
export const LINK_URI = /^(https?:\/\/[^\s)]+|#[\w-]+)$/

const span = (name: string, cls: string, rule?: RegExp, key?: string) => Mark.create({
  name,
  parseHTML: () => [{ tag: `span.${cls}` }],
  renderHTML: () => ['span', { class: cls }, 0],
  addInputRules() { return rule ? [markInputRule({ find: rule, type: this.type })] : [] },
  addKeyboardShortcuts() { return key ? { [key]: () => this.editor.commands.toggleMark(name) } : {} },
})
/** `[[words]]`, typed, becomes the Focus mark at once, so what is on screen is what the file will say. */
export const Focus = span('focus', 'hl-focus', /(?:\[\[)([^\]]+)(?:\]\])$/, 'Mod-Shift-h')
export const Neg = span('neg', 'hl-neg', /(?:\[-)([^\]]+?)(?:-\])$/)
export const Pos = span('pos', 'hl-pos', /(?:\[\+)([^\]]+?)(?:\+\])$/)
/** Italic, written `*words*` in the file. Typed `*words*` (not `**`) becomes it at once; ⌘I toggles it. */
export const Italic = Mark.create({
  name: 'italic',
  parseHTML: () => [{ tag: 'em' }, { tag: 'i' }],
  renderHTML: () => ['em', 0],
  addInputRules() { return [markInputRule({ find: /(?:^|[^*\w])\*([^*\s](?:[^*]*[^*\s])?)\*$/, type: this.type })] },
  addKeyboardShortcuts() { return { 'Mod-i': () => this.editor.commands.toggleMark('italic') } },
})

// The title is the doc's name (the sidebar, the breadcrumb, the doc list): plain words.
export const DocTitle = Node.create({ name: 'docTitle', content: 'inline*', marks: '', defining: true, parseHTML: () => [{ tag: 'h1.doc-title' }], renderHTML: () => ['h1', { class: 'doc-title' }, 0] })
export const DocSubtitle = Node.create({ name: 'docSubtitle', content: 'inline*', marks: '_', defining: true, parseHTML: () => [{ tag: 'p.doc-sub' }], renderHTML: () => ['p', { class: 'doc-sub' }, 0] })

export const SectionHead = Node.create({
  name: 'sectionHead', content: 'inline*', marks: '_', defining: true,
  addAttributes: () => ({ id: { default: '', rendered: false } }),
  parseHTML: () => [{
    tag: 'h2',
    getAttrs: (dom) => ({ id: (dom as HTMLElement).id || '' }),
    getContent: (dom, schema) => {
      const el = dom as HTMLElement
      const from = el.querySelector('.sec-h-text') ?? el.querySelector('a')
      const text = (from?.textContent ?? [...el.childNodes].filter((n) => !(n instanceof Element && n.classList.contains('fold'))).map((n) => n.textContent).join('')).trim()
      return text ? Fragment.from(schema.text(text)) : Fragment.empty
    },
  }],
  renderHTML: ({ node }) => {
    const id = node.attrs.id as string
    return ['h2', id ? { id } : {},
      ['button', { class: 'fold', type: 'button', 'aria-expanded': 'true', 'aria-label': 'Fold section', contenteditable: 'false' }, CHEVRON],
      ['span', { class: 'sec-h-text' }, 0]]
  },
})
/* The fold chevron drawn by the editor itself, as drawIcons would draw it: a page script swapping an <i> for it inside
   the editor's heading made ProseMirror redraw the section, figures and all, in the middle of a click. */
const SVG_NS = 'http://www.w3.org/2000/svg'
const CHEVRON: DOMOutputSpec = (() => {
  const [, attrs, kids = []] = ChevronDown
  return [`${SVG_NS} svg`, { ...attrs, 'data-lucide': 'chevron-down', 'stroke-width': 1.5, class: 'lucide lucide-chevron-down' },
    ...kids.map(([tag, a]): DOMOutputSpec => [`${SVG_NS} ${tag}`, a])] as DOMOutputSpec
})()
export const SectionBody = Node.create({ name: 'sectionBody', content: 'block*', renderHTML: () => ['div', { class: 'sec-body' }, 0] })
/* A section carries its head's id, as the read view's does (folding and Contents find sections by it). The editor
   sets it here, never the page: a foreign change to this element made ProseMirror redraw the section, figures and
   all, in the middle of a click. Classes the fold control adds (folded) are not the editor's to undo. */
export const Section = Node.create({
  name: 'section', content: 'sectionHead sectionBody',
  renderHTML: () => ['section', { class: 'doc-sec' }, 0],
  addNodeView: () => ({ node }) => {
    const dom = document.createElement('section')
    dom.className = 'doc-sec'
    const setId = (n: typeof node) => { const id = String(n.firstChild?.attrs.id ?? ''); if (id) dom.id = id; else dom.removeAttribute('id') }
    setId(node)
    return {
      dom, contentDOM: dom,
      update: (n) => { if (n.type.name !== 'section') return false; setId(n); return true },
      ignoreMutation: (m) => m.type === 'attributes' && m.target === dom,
    }
  },
})

/** The base nodes and marks, in the shape of the Block union. */
export const schemaExtensions = () => [
  Document.extend({ content: 'docTitle docSubtitle block* section*' }),
  Paragraph, Text, Bold, Italic, Focus, Neg, Pos, UrlPill,
  Link.configure({ autolink: false, linkOnPaste: false, openOnClick: false, isAllowedUri: (url) => LINK_URI.test(url), HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' } }).extend({
    // `[words](address)`, typed, becomes the link at once.
    addInputRules() {
      return [new InputRule({ find: /\[([^\][]+)\]\((https?:\/\/[^\s)]+|#[\w-]+)\)$/, handler: ({ state, range, match }) => {
        state.tr.replaceWith(range.from, range.to, state.schema.text(match[1], [this.type.create({ href: match[2] })]))
      } })]
    },
  }),
  // Subheadings only: a section's own heading is its sectionHead.
  Heading.configure({ levels: [3] }).extend({
    addAttributes: () => ({ level: { default: 3 }, id: { default: '', rendered: false } }),
    renderHTML: ({ node }) => ['h3', node.attrs.id ? { id: node.attrs.id as string } : {}, 0],
    // Only `### `: a `# ` or `## ` is a section heading, made by the editor's own rule (behaviour.ts).
    addInputRules() { return [textblockTypeInputRule({ find: /^###\s$/, type: this.type, getAttributes: { level: 3 } })] },
  }),
  // A quote is one text; a list item is its words and at most one list under it.
  Blockquote.extend({ content: 'paragraph' }),
  HorizontalRule,
  BulletList.configure({ HTMLAttributes: { class: 'doc-list' } }), OrderedList.configure({ HTMLAttributes: { class: 'doc-list' } }),
  ListItem.extend({ content: 'paragraph (bulletList | orderedList)?' }),
  DocTitle, DocSubtitle, Section, SectionHead, SectionBody,
]
