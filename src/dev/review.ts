/* Dev review page: every example (or the stress deck, or the linked slides) in both styles, validated and measured for
   overflow. Query: style=both|consulting|pitch, theme=ink|paper, stress=1, linked=1, only=<index>, full=1. Sets
   window.__fit. With linked=1 each slide linked to a table is checked against its hand-made twin after it (SC-007). */
import '@/fonts.css'
import '@/engine/slides/slides.css'
import { MENU, catalogue, describe, validateDeck } from '@/engine/slides/schema'
import { contexts, mountSlide } from '@/engine/slides/render'
import { esc } from '@/engine/components/text'
import { fitIssues, layoutLints } from '@/engine/slides/lints'
import { FOOTER, STARTERS } from '@/engine/starters'
import type { Slide, Style, Theme } from '@/engine/types'
import { ruleChecks } from '@/engine/agent/checks'
import { stressFor } from '../../tests/fixtures/stress'
import { linkedFor } from '../../tests/fixtures/linked-slides'
import baseline from '../../tests/fixtures/starters-788f4d7.json' with { type: 'json' }

declare global { interface Window { __fit?: { issues: number; warnings: number } } }

type Choice = 'both' | Style
const q = new URLSearchParams(location.search)
const STRESS = q.has('stress'), LINKED = !STRESS && q.has('linked')
// One entry per figure: the starters (the gallery), with ?stress=1 every field at its limit, or with ?linked=1 slides
// made from a table, each before its hand-made twin.
interface Entry { id: string; template: Slide['template']; name: string; consulting: Slide; pitch?: Slide }
const strip = ({ name: _name, ...rest }: Slide & { name: string }): Slide => rest
const linkedSet = async (): Promise<Entry[]> => {
  const [c, p] = await Promise.all([linkedFor('consulting'), linkedFor('pitch')])
  return c.map((sc, i) => ({ id: `linked-${i + 1}`, template: sc.template, name: sc.name, consulting: strip(sc), pitch: strip(p[i]) }))
}
const SOURCE: Entry[] = LINKED ? await linkedSet() : STRESS
  ? stressFor('consulting').map((sc, i) => ({ id: `stress-${i + 1}`, template: sc.template, name: sc.name, consulting: strip(sc), pitch: strip(stressFor('pitch')[i]) }))
  : STARTERS.map((s) => ({ id: s.id, template: s.consulting.template, name: s.label, consulting: s.consulting, pitch: s.pitch }))
// A starter may have no version in a style (Them vs us in pitch): each style's deck holds only its own, and pos maps
// an entry to its place in that deck (-1: none).
const pos = (style: Style, i: number): number => SOURCE[i][style] ? SOURCE.slice(0, i).filter((ex) => ex[style]).length : -1
const deckFor = (style: Style, theme: Theme) => ({ style, theme, accent: null, footer: FOOTER, slides: SOURCE.flatMap((ex) => ex[style] ?? []) })

const state: { style: Choice; theme: Theme } = { style: (q.get('style') as Choice | null) || 'both', theme: (q.get('theme') as Theme | null) || 'ink' }
const only = q.get('only')
// ?compare=788f4d7: each starter's 788f4d7 version (left) next to the current one (right), per style.
const COMPARE = !STRESS && q.get('compare') === '788f4d7'
// Matched by id: starters archived since then drop out, so each current starter meets its own old version.
const BASE = (baseline as unknown as { id: string; consulting: Slide; pitch: Slide }[]).filter((b) => STARTERS.some((s) => s.id === b.id))
const baseDeck = (style: Style, theme: Theme) => ({ style, theme, accent: null, footer: 'FinBridge · Seed memorandum', slides: BASE.map((b) => b[style]) })
if (q.get('full')) document.body.classList.add('full')
const listEl = document.getElementById('list') as HTMLElement
const ro = new ResizeObserver((es) => es.forEach((e) => (e.target.firstElementChild as HTMLElement | null)?.style.setProperty('--s', String(e.contentRect.width / 1920))))

function render() {
  document.querySelectorAll<HTMLElement>('.seg').forEach((seg) => seg.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.v === state[seg.dataset.key as keyof typeof state]))))
  const styles: Style[] = state.style === 'both' ? ['consulting', 'pitch'] : [state.style]
  const decks = Object.fromEntries(styles.map((st) => [st, deckFor(st, state.theme)])) as Record<Style, ReturnType<typeof deckFor>>
  const ctx = Object.fromEntries(styles.map((st) => [st, contexts(decks[st])])) as Record<Style, ReturnType<typeof contexts>>
  const checks = Object.fromEntries(styles.map((st) => [st, validateDeck(decks[st])])) as Record<Style, ReturnType<typeof validateDeck>>

  listEl.innerHTML = `<details><summary>The menu the router sees: catalogue()</summary><pre>${esc(catalogue())}</pre></details>`
    + SOURCE.map((ex, i) => (only !== null && +only !== i ? '' : `
    <figure data-i="${i}">
      <figcaption><span class="id">${String(i + 1).padStart(2, '0')} · ${ex.id} · ${styles.map((st) => pos(st, i) < 0 ? '–' : MENU[ex.template].variant(decks[st].slides[pos(st, i)])).join(' / ')}</span><b>${ex.name}</b><span class="badges"></span></figcaption>
      <div class="frames ${styles.length > 1 || COMPARE ? 'two' : ''}">${styles.map((st) => (COMPARE ? `<div class="frame-wrap"><div class="frame-label">${st} · 788f4d7</div><div class="frame" data-base="${st}"></div></div>` : '') + `<div class="frame-wrap">
        ${styles.length > 1 || COMPARE ? `<div class="frame-label">${st}${COMPARE ? ' · Acme' : ''}</div>` : ''}<div class="frame" data-style="${st}"></div></div>`).join('')}</div>
      <div class="issues"></div>
      <details><summary>Agent output (JSON)</summary><pre>${esc(styles.map((st) => (styles.length > 1 ? `// ${st}\n` : '') + JSON.stringify(decks[st].slides[pos(st, i)] ?? null, null, 2)).join('\n\n'))}</pre></details>
      <details><summary>Template card: describe("${ex.template}", "${styles[0]}")</summary><pre>${esc(JSON.stringify(describe(ex.template, styles[0]), null, 2))}</pre></details>
    </figure>`)).join('')

  let bad = 0, warn = 0
  listEl.querySelectorAll<HTMLElement>('figure').forEach((fig) => {
    const i = Number(fig.dataset.i), lines: { cls: string; text: string }[] = []
    fig.querySelectorAll<HTMLElement>('.frame[data-style]').forEach((fr) => {
      const st = fr.dataset.style as Style, at = pos(st, i)
      if (at < 0) { fr.textContent = `No ${st} version.`; return }
      mountSlide(fr, decks[st].slides[at], ctx[st][at], decks[st]); ro.observe(fr)
    })
    fig.querySelectorAll<HTMLElement>('.frame[data-base]').forEach((fr) => {
      const d = baseDeck(fr.dataset.base as Style, state.theme)
      mountSlide(fr, d.slides[i], contexts(d)[i], d); ro.observe(fr)
    })
    styles.forEach((st) => {
      const pre = styles.length > 1 ? `${st}: ` : '', own = (p: string) => p.startsWith(`slides[${pos(st, i)}].`)
      checks[st].errors.filter(own).forEach((e) => lines.push({ cls: '', text: pre + e }))
      checks[st].warnings.filter(own).forEach((w) => lines.push({ cls: 'w', text: pre + w }))
      const slide = fig.querySelector<HTMLElement>(`.frame[data-style="${st}"] .slide`)
      if (!slide) return
      fitIssues(slide, st).forEach((e) => lines.push({ cls: '', text: `${pre}layout: ${e}` }))
      const lint = layoutLints(slide, st)
      lint.issues.forEach((e) => lines.push({ cls: '', text: `${pre}layout: ${e}` }))
      lint.warnings.forEach((w) => lines.push({ cls: 'w', text: `${pre}layout: ${w}` }))
      if (LINKED && SOURCE[i].name.startsWith('Linked')) lines.push(twinCheck(st, i, decks[st], ctx[st], checks[st]))
    })
    const errs = lines.filter((l) => !l.cls).length, warns = lines.filter((l) => l.cls === 'w').length
    bad += errs; warn += warns
    const badges = fig.querySelector('.badges'), issues = fig.querySelector('.issues')
    if (badges) badges.innerHTML = errs ? `<span class="badge bad">${errs} issue${errs > 1 ? 's' : ''}</span>` : warns ? `<span class="badge warn">${warns} warning${warns > 1 ? 's' : ''}</span>` : '<span class="badge">valid · fits</span>'
    if (issues) issues.innerHTML = lines.map((l) => `<div class="${l.cls}">${esc(l.text)}</div>`).join('')
  })
  const summary = document.getElementById('summary')
  if (summary) summary.textContent = bad ? `${bad} issues · ${warn} warnings` : warn ? `all fit · ${warn} warnings` : 'all slides valid and fit'
  window.__fit = { issues: bad, warnings: warn }
}

/** SC-007: a linked slide (at `i`) and its hand-made twin (at `i + 1`), drawn in the same place, must give the same
    slide, the same validation and the same rule checks. */
function twinCheck(st: Style, i: number, deck: ReturnType<typeof deckFor>, ctx: ReturnType<typeof contexts>, v: ReturnType<typeof validateDeck>): { cls: string; text: string } {
  const pre = state.style === 'both' ? `${st}: ` : '', a = pos(st, i), b = pos(st, i + 1)
  const draw = (slide: Slide) => {
    const host = document.createElement('div')
    host.className = 'frame twin'
    document.body.append(host)
    const el = mountSlide(host, slide, ctx[a], deck), t = el.querySelector<HTMLElement>('.title')
    const lines = t ? Math.round(t.clientHeight / parseFloat(getComputedStyle(t).lineHeight)) : 1
    const out = { html: el.outerHTML, rules: ruleChecks(slide, st, lines).map((c) => `${c.id} ${c.ok}`).join() }
    host.remove()
    return out
  }
  const own = (n: number) => [...v.errors, ...v.warnings].filter((m) => m.startsWith(`slides[${n}].`)).map((m) => m.slice(`slides[${n}].`.length)).join('\n')
  const x = draw(deck.slides[a]), y = draw(deck.slides[b])
  const diff = [x.html !== y.html && 'the slide drawn', own(a) !== own(b) && 'validation', x.rules !== y.rules && 'rule checks'].filter(Boolean)
  return diff.length ? { cls: '', text: `${pre}differs from the hand-made twin: ${diff.join(', ')}` } : { cls: 'ok', text: `${pre}same as the hand-made twin: slide, validation and rule checks` }
}

document.querySelectorAll<HTMLElement>('.seg').forEach((seg) => seg.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => {
  if (seg.dataset.key === 'style') state.style = b.dataset.v as Choice
  else state.theme = b.dataset.v as Theme
  render()
})))
// Load every face before measuring; otherwise charts and headlines lay out in the fallback font.
void Promise.all(['800 100px Archivo', '900 100px Archivo', '400 30px Geist', '600 30px Geist', 'italic 400 30px Geist', 'italic 600 30px Geist', 'italic 800 100px Archivo', "500 20px 'Geist Mono'"].map((f) => document.fonts.load(f)))
  .then(() => document.fonts.ready).then(render)
