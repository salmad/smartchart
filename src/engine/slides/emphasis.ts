/* `*italic*`, `**bold**` and `***both***`, read as CommonMark reads them (spec 6.2, for `*` only: `_` is text here), so
   what a model writes means what it expects, and every string serialize() writes reads back the same. One reader for the
   markup (markup.ts), the renderer (components/text.ts) and plain text (schema.ts). */

export type Emph = 'b' | 'i'
/** One pairing: the star positions it uses on each side, and the characters between them that take its mark. */
export interface EmphSpan { mark: Emph; open: [number, number]; close: [number, number] }

const WS = /\s/u, PUNCT = /[\p{P}\p{S}]/u
const ws = (c: string | undefined) => c === undefined || WS.test(c)
const punct = (c: string | undefined) => c !== undefined && PUNCT.test(c)

interface Run { at: number; orig: number; left: number; right: number; open: boolean; close: boolean; live: boolean }

/** Every pairing in `s`, outermost last. Stars not in one are text. */
export function emphasis(s: string): EmphSpan[] {
  const runs: Run[] = []
  for (let i = 0; i < s.length;) {
    if (s[i] !== '*') { i++; continue }
    let j = i
    while (s[j] === '*') j++
    const prev = s[i - 1], next = s[j]
    const leftFlank = !ws(next) && (!punct(next) || ws(prev) || punct(prev))
    const rightFlank = !ws(prev) && (!punct(prev) || ws(next) || punct(next))
    runs.push({ at: i, orig: j - i, left: i, right: j, open: leftFlank, close: rightFlank, live: true })
    i = j
  }
  const out: EmphSpan[] = []
  for (let c = 0; c < runs.length; c++) {
    const closer = runs[c]
    if (!closer.close) continue
    while (closer.right > closer.left) {
      let o = c - 1
      for (; o >= 0; o--) {
        const op = runs[o]
        if (!op.live || !op.open || op.right === op.left) continue
        // The rule of three: a run that can both open and close does not pair across a total that is a multiple of 3.
        const both = op.close || closer.open, sum = op.orig + closer.orig
        if (both && sum % 3 === 0 && !(op.orig % 3 === 0 && closer.orig % 3 === 0)) continue
        break
      }
      if (o < 0) break
      const op = runs[o], use = op.right - op.left >= 2 && closer.right - closer.left >= 2 ? 2 : 1
      out.push({ mark: use === 2 ? 'b' : 'i', open: [op.right - use, op.right], close: [closer.left, closer.left + use] })
      op.right -= use
      closer.left += use
      for (let k = o + 1; k < c; k++) runs[k].live = false
    }
  }
  return out
}

/** `s` with its emphasis stars removed (the words alone). */
export function stripEmphasis(s: string): string {
  const drop = new Set<number>()
  for (const e of emphasis(s)) for (const [a, b] of [e.open, e.close]) for (let i = a; i < b; i++) drop.add(i)
  return drop.size ? [...s].filter((_, i) => !drop.has(i)).join('') : s
}

/** `s` with each pairing drawn as HTML: <strong> for bold, <em> for italic. */
export function emphasisHTML(s: string): string {
  const spans = emphasis(s)
  if (!spans.length) return s
  const at = new Map<number, string>(), skip = new Set<number>()
  for (const e of spans) {
    const tag = e.mark === 'b' ? 'strong' : 'em'
    at.set(e.open[0], `<${tag}>`); at.set(e.close[0], `</${tag}>`)
    for (const [a, b] of [e.open, e.close]) for (let i = a + 1; i < b; i++) skip.add(i)
  }
  let out = ''
  for (let i = 0; i < s.length; i++) if (!skip.has(i)) out += at.get(i) ?? s[i]
  return out
}
