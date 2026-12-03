/* The four target diagrams (docs/superpowers/specs/2026-12-03-diagrams-examples.md) in Occam's vocabulary, drawn at
   DIAGRAM_FRAMES.consulting.full (1664×641). LAYERS also fits the pitch frame (1664×559) at pitch text sizes.
   ENGINE keeps the examples' known flaw: its dashed feedback link crosses the group's frame. */

/** A box with its title (and optional line), left-aligned 20px in, or centred when it has no line. */
const box = (x: number, y: number, w: number, h: number, title: string, line?: string, cls = '') =>
  `<g class="box${cls ? ` ${cls}` : ''}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>`
  + (line
    ? `<text class="title" x="${x + 20}" y="${y + 32}" dominant-baseline="central">${title}</text><text class="line" x="${x + 20}" y="${y + 66}" dominant-baseline="central">${line}</text>`
    : `<text class="title" x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" dominant-baseline="central">${title}</text>`)
  + '</g>'
const group = (x: number, y: number, w: number, h: number, title: string, inner: string, cls = '') =>
  `<g class="group${cls ? ` ${cls}` : ''}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/><text class="title" x="${x + 24}" y="${y + 33}" dominant-baseline="central">${title}</text>${inner}</g>`
const label = (x: number, y: number, text: string, anchor = '') =>
  `<text class="label" x="${x}" y="${y}"${anchor ? ` text-anchor="${anchor}"` : ''} dominant-baseline="central">${text}</text>`
const swatch = (x: number, y: number, text: string, cls = '') =>
  `<rect${cls ? ` class="${cls}"` : ''} x="${x}" y="${y}" width="18" height="18" rx="4"/>${label(x + 28, y + 9, text)}`
const lane = (y: number, h: number, name: string) =>
  `<g class="lane"><rect x="1" y="${y}" width="1662" height="${h}"/>${label(25, y + h / 2, name)}</g>`

const row = (y: number, items: [string, string][]) => items.map(([t, l], i) => box(25 + 410 * i, y, 384, 92, t, l)).join('')

/** Layered architecture: three stacked groups, a labelled hand-off, a two-way link, a legend. */
export const LAYERS = group(1, 1, 1662, 172, 'Credit decisioning and origination', row(64, [
  ['Underwriting', 'Affordability and risk'], ['Decisioning', 'Approve, refer or decline'], ['Pricing', 'Risk bands and margins'], ['Product selection', 'Products, limits, terms'],
]))
  + '<path class="link" d="M832 173 L832 231"/>' + label(852, 203, 'Proposed credit terms')
  + group(1, 233, 1662, 172, 'Credit management system', row(296, [
    ['Offer calculation', 'Validates the terms'], ['Contracting', 'Pins terms and evidence'], ['Credit drawdown', 'Facilities and limits'], ['Servicing', 'Interest and repayments'],
  ]), 'tone-focus')
  + '<path class="link both" d="M832 405 L832 445"/>'
  + '<g class="group tone-2"><rect x="1" y="445" width="1662" height="64" rx="12"/><text class="title" x="25" y="477" dominant-baseline="central">Generic ledger core</text><text class="line" x="400" y="477" dominant-baseline="central">Journals, balances and reservations</text></g>'
  + `<g class="legend">${swatch(1, 528, 'Existing')}${swatch(170, 528, 'New build', 'tone-focus')}${swatch(350, 528, 'Shared platform', 'tone-2')}</g>`

/** Workflow in lanes: one row per owner, right-angled links, a labelled link. */
export const LANES = lane(1, 170, 'Customer') + lane(171, 170, 'Bank officer') + lane(341, 170, 'Credit system')
  + box(260, 50, 240, 72, 'Applies') + box(560, 220, 240, 72, 'Checks file') + box(860, 390, 240, 72, 'Decides', undefined, 'tone-focus')
  + box(1160, 50, 240, 72, 'Signs offer') + box(1160, 390, 240, 72, 'Books loan')
  + '<path class="link" d="M380 122 L380 256 L556 256"/><path class="link" d="M680 292 L680 426 L856 426"/>'
  + '<path class="link" d="M980 390 L980 86 L1156 86"/>' + label(1000, 256, 'Offer')
  + '<path class="link" d="M1280 122 L1280 386"/>'
  + `<g class="legend">${swatch(1, 561, 'Step')}${swatch(140, 561, 'Automated decision', 'tone-focus')}</g>`

/** Driver tree: left to right, operators at the branches, one focus leaf and an annotation. */
const branch = (x: number, from: number, a: number, b: number) =>
  `<path class="link plain" d="M${x} ${from} L${x + 70} ${from} M${x + 70} ${a} L${x + 70} ${b} M${x + 70} ${a} L${x + 140} ${a} M${x + 70} ${b} L${x + 140} ${b}"/>`
const op = (x: number, y: number, o: string) => `<text class="op" x="${x}" y="${y}" dominant-baseline="central">${o}</text>`
export const TREE = box(1, 289, 220, 64, 'Profit')
  + box(361, 145, 220, 64, 'Revenue') + box(361, 433, 220, 64, 'Costs')
  + box(721, 73, 220, 64, 'Volume') + box(721, 217, 220, 64, 'Price', undefined, 'tone-focus') + box(721, 361, 220, 64, 'Fixed') + box(721, 505, 220, 64, 'Variable')
  + branch(221, 321, 177, 465) + op(303, 321, '−')
  + branch(581, 177, 105, 249) + op(663, 177, '×')
  + branch(581, 465, 393, 537) + op(663, 465, '+')
  + label(965, 249, '+6% is the lever')

/** A process inside a group: inputs from outside, an output, a dashed feedback link that crosses the group's frame. */
export const ENGINE = box(1, 150, 260, 64, 'Bureau data') + box(1, 270, 260, 64, 'Bank statements')
  + group(341, 100, 900, 300, 'Underwriting engine', box(381, 210, 240, 72, 'Collect') + box(661, 210, 240, 72, 'Score') + box(941, 210, 240, 72, 'Price'), 'tone-focus')
  + '<path class="link" d="M261 182 L337 182"/><path class="link" d="M261 302 L337 302"/>'
  + '<path class="link" d="M621 246 L657 246"/><path class="link" d="M901 246 L937 246"/>'
  + box(1361, 210, 240, 72, 'Offer', undefined, 'tone-2') + '<path class="link" d="M1241 246 L1357 246"/>'
  + '<path class="link dashed" d="M1481 282 L1481 470 L781 470 L781 286"/>' + label(1131, 500, 'Outcomes recalibrate scores', 'middle')
  + `<g class="legend">${swatch(1, 590, 'Engine', 'tone-focus')}${swatch(160, 590, 'Decision', 'tone-2')}</g>`

/** LAYERS redrawn for a doc figure: DIAGRAM_DOC's 1440-wide frame at the doc's text sizes (title 34, line 30, label
    26), two groups and a labelled hand-off, about 500 high. */
const docBox = (x: number, y: number, title: string, line: string) =>
  `<g class="box"><rect x="${x}" y="${y}" width="447" height="120" rx="6"/><text class="title" x="${x + 24}" y="${y + 38}" dominant-baseline="central">${title}</text><text class="line" x="${x + 24}" y="${y + 84}" dominant-baseline="central">${line}</text></g>`
const docGroup = (y: number, title: string, items: [string, string][], cls = '') =>
  `<g class="group${cls ? ` ${cls}` : ''}"><rect x="1" y="${y}" width="1438" height="214" rx="12"/><text class="title" x="25" y="${y + 40}" dominant-baseline="central">${title}</text>`
  + items.map(([t, l], i) => docBox(25 + 471 * i, y + 78, t, l)).join('') + '</g>'
export const DOC_LAYERS = docGroup(1, 'Credit decisioning', [['Underwriting', 'Affordability, risk'], ['Decisioning', 'Approve or refer'], ['Pricing', 'Risk bands']])
  + '<path class="link" d="M720 215 L720 289"/>' + `<text class="label" x="744" y="252" dominant-baseline="central">Proposed terms</text>`
  + docGroup(289, 'Credit management', [['Offer', 'Validates terms'], ['Contracting', 'Pins evidence'], ['Servicing', 'Repayments']], 'tone-focus')
