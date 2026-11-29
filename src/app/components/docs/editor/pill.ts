/* A bare web address in the editor: one atom drawn as the read view's pill (components/text.ts renderPill), selected as
   one unit and gone with one Backspace. The file holds the bare address (docs/prose.ts). Pasted on its own, an address
   is read as Markdown, where a bare address is a pill; pasted over selected words, it links them (the rule below:
   the link extension's own reads the pasted slice, where the address is already a pill). */
import { Node } from '@tiptap/core'
import { Plugin, TextSelection } from '@tiptap/pm/state'
import { renderPill } from '@/engine/components/text'
import { namePill } from '@/engine/docs/mount'
import { pageName } from '@/app/pageNames'
import { LINK_URI } from './schema'

const pillDOM = (href: string): HTMLElement => {
  const t = document.createElement('template')
  t.innerHTML = renderPill(href)
  const a = t.content.firstElementChild as HTMLAnchorElement
  a.contentEditable = 'false'
  namePill(a, pageName)
  return a
}

export const UrlPill = Node.create({
  name: 'urlPill',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,
  // Before the link mark, which reads any a[href].
  priority: 1100,
  addAttributes: () => ({ href: { default: '', rendered: false } }),
  parseHTML: () => [{ tag: 'a.pill[href]', getAttrs: (dom) => ({ href: (dom as HTMLElement).getAttribute('href') ?? '' }) }],
  renderHTML: ({ node }) => pillDOM(String(node.attrs.href)),
  // Copied as text, and read by the link's paste rule, a pill is its address.
  renderText: ({ node }) => String(node.attrs.href),
  addProseMirrorPlugins() {
    return [new Plugin({ props: {
      // A click selects the pill, as it does any word: the editor never leaves the page (its links don't either).
      handleDOMEvents: { click: (_view, e) => { if ((e.target as Element | null)?.closest?.('a.pill')) e.preventDefault(); return false } },
      handlePaste: (view, e) => {
        const text = e.clipboardData?.getData('text/plain').trim() ?? '', { selection, schema } = view.state, link = schema.marks.link
        if (selection.empty || !link || !/^https?:\/\//.test(text) || !LINK_URI.test(text)) return false
        // The cursor goes after the linked words, as a paste leaves it.
        const tr = view.state.tr.addMark(selection.from, selection.to, link.create({ href: text }))
        view.dispatch(tr.setSelection(TextSelection.create(tr.doc, selection.to)).removeStoredMark(link))
        return true
      },
    } })]
  },
})
