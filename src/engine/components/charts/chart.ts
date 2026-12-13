/* Charts: SVG for shapes, HTML for every label. `chart.kind` picks the drawing: bars (bar and line
   series, stacked, 100% or side by side, with computed annotations), waterfall, timeline, ranked or matrix.
   Colours come from the allocator (colours.js) as slots; this file never picks a colour. */
import { annotationLabel, annotationSeries, axisBreak, fmt, shares } from "./chart-math.js";
import { seriesSlots } from "../../slides/colours.js";
import type { Slot } from "../../slides/colours.js";
import type { Chart, Series } from "../../types.js";
import { esc, hits, labelPx, lbl, plotRects, thinCategories, topRounded } from "./chart-parts.js";
import type { Rect } from "./chart-parts.js";
import { waterfallChart } from "./chart-waterfall.js";
import { timelineChart } from "./chart-timeline.js";
import { rankedChart } from "./chart-ranked.js";
import { matrixChart } from "./chart-matrix.js";

/** A note number pinned on a data point. */
export interface Marker { n: number; series: number; index: number }
/** What drawing needs from the allocator. */
export interface SeriesColours { slots: (Slot | null)[]; labelled: boolean[] }

const niceStep = (raw: number) => { const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };

/** A chart of only lines draws as lines (end labels, no legend); its focus series is shaded unless it says `area: false`. */
export const drawsAsLines = (c: Chart): boolean => (c.kind || "bars") === "bars" && (c.series ?? []).every((s) => s.mark === "line");

/** `colours`: { slots, labelled } from allocate(); computed here when a caller has none. */
export function drawChart(host: HTMLElement, spec: Chart, markers: Marker[] = [], colours: SeriesColours = seriesSlots(spec)): void {
  const kind = spec.kind || "bars", series = spec.series ?? [];
  const allLines = drawsAsLines(spec);
  // One series needs no legend: the title names it.
  const legend = kind !== "bars" || allLines || series.length < 2 ? "" : `<div class="legend">${series.map((s, i) =>
    `<span class="c-${colours.slots[i]}"><i class="${s.mark === "line" ? "line" : ""}"></i>${esc(s.name)}</span>`).join("")}</div>`;
  host.innerHTML = `${legend}<div class="plot"></div>`;
  const box = host.querySelector<HTMLElement>(".plot");
  if (!box) return;
  const W = box.clientWidth, H = box.clientHeight;
  if (kind === "waterfall") return waterfallChart(box, spec, W, H);
  if (kind === "timeline") return timelineChart(box, spec, W, H);
  if (kind === "ranked") return rankedChart(box, spec, W, H);
  if (kind === "matrix") return matrixChart(box, spec, W, H);
  (allLines ? lines : bars)(box, spec, W, H, markers, colours);
}

// Bars, side by side or stacked, with line series over them: a line in the bars' unit shares their
// scale (a target or average); a line in another unit gets its own scale. No axes: values sit on the data.
const span = (a: { from?: number; to?: number }) => (a.to ?? 0) - (a.from ?? 0);

/* Bars and lines draw from a validated chart: series and categories are present. */
type BarsChart = Chart & { series: Series[]; categories: string[] };
const asBars = (c: Chart): BarsChart => ({ ...c, series: c.series ?? [], categories: c.categories ?? [] });

function bars(box: HTMLElement, chart: Chart, W: number, H: number, markers: Marker[], { slots, labelled }: SeriesColours) {
  const spec = asBars(chart);
  const B = spec.series.filter((s) => s.mark !== "line"), L = spec.series.filter((s) => s.mark === "line");
  const pct = spec.stacking === "percent" && B.length > 1, stacked = (spec.stacking === "stacked" || pct) && B.length > 1;
  const sh = pct ? shares(spec) : null, val = (s: Series, i: number) => (sh ? sh[B.indexOf(s)][i] : s.values[i]);
  const unit = pct ? "{v}%" : B[0].format || spec.format;
  const anns = pct ? [] : spec.annotations || [], arrows = anns.filter((a) => a.type !== "target"), targets = anns.filter((a) => a.type === "target");
  const brk = stacked ? null : axisBreak(spec);
  // A target keeps a gutter on the right for its label, level with the end of its line.
  const gutter = targets.length ? 190 : 0;
  // Headroom above the bars: arrows, note markers and a cut outlier bar need room; otherwise one value label's height,
  // or two when a line on the bars' scale can put its labels over theirs.
  const roomy = arrows.length > 0 || markers.length > 0 || !!brk, lp = labelPx(box);
  const shared = L.some((s) => (s.format || spec.format) === unit);
  const P = { t: roomy ? 96 : lp + 28 + (shared ? lp + 12 : 0), b: lp + 22 }, ph = H - P.t - P.b, n = spec.categories.length, band = (W - gutter) / n;
  const totals = spec.categories.map((_, i) => B.reduce((sum, s) => sum + Math.max(0, val(s, i)), 0));
  const bMax = Math.max(brk ? brk.cap : stacked ? Math.max(...totals) : Math.max(...B.flatMap((s) => s.values)), ...targets.map((a) => a.value ?? NaN));
  const own = L.filter((s) => (s.format || spec.format) !== unit);
  // Below zero: the bars' scale reaches down to the lowest value on it (a bar, a line in the bars' unit or a target),
  // so zero sits inside the plot, with a label's height of room under the lowest point for its value.
  const bMin = Math.min(0, ...(stacked ? [] : B.flatMap((s) => s.values)), ...L.filter((s) => !own.includes(s)).flatMap((s) => s.values), ...targets.map((a) => a.value ?? 0));
  // A line's label under a bar below zero moves down past the bar's own label: two labels' room then.
  const negBars = !stacked && B.some((s) => s.values.some((v) => v < 0)), negLines = L.some((s) => !own.includes(s) && s.values.some((v) => v < 0));
  const drop = bMin < 0 ? (lp + 28) * (negBars && negLines ? 2 : 1) : 0;
  const lVals = own.flatMap((s) => s.values), lMax = own.length ? Math.max(...lVals) : 1, lMin = own.length ? Math.min(...lVals) : 0;
  // Each arrow level takes headroom from the bars, so annotations never leave the plot.
  const head = roomy ? .86 - .13 * Math.min(arrows.length, 3) : 1;
  // A line in another unit gets its own band above the bars and their labels, so it never runs through them.
  // It has no axis and every point is labelled, so it spans its own range (lowest to highest), not zero up.
  // The band is at least 56 px high; below it, a label's height of clear space, then the bars.
  const room = ph * head, lineBand = own.length ? Math.max(room * .28, 56) : 0, gap = own.length ? 52 : 0;
  const bandTop = P.t + ph - room, bandBottom = bandTop + lineBand, barsH = room - lineBand - gap;
  const k = (barsH - drop) / (bMax - bMin), zero = P.t + ph - drop + bMin * k, yb = (v: number) => zero - v * k;
  const yLine = (v: number) => lMax === lMin ? (bandTop + bandBottom) / 2 : bandBottom - ((v - lMin) / (lMax - lMin)) * (bandBottom - bandTop);
  const yOf = (s: Series) => (own.includes(s) ? yLine : yb);
  const gw = band * .56, bw = stacked ? gw : gw / B.length, xc = (i: number) => band * i + band / 2;
  const barX = (s: Series, i: number) => (stacked ? xc(i) - gw / 2 : xc(i) - gw / 2 + B.indexOf(s) * bw) + 4;
  // Target lines go first, so the bars pass in front of them.
  let g = targets.map((a) => `<line class="target" x1="0" x2="${W}" y1="${yb(a.value ?? NaN)}" y2="${yb(a.value ?? NaN)}"/>`).join("")
    + `<line class="base${bMin < 0 ? " zero" : ""}" x1="0" x2="${W - gutter}" y1="${zero}" y2="${zero}"/>`, t = "";
  const pos: [number, number][][] = spec.series.map(() => []), acc = spec.categories.map(() => 0), tops = spec.categories.map(() => Infinity);
  spec.categories.forEach((c, i) => { t += lbl("cat", xc(i), P.t + ph + 16, "tc", esc(c)); });
  spec.series.forEach((s, si) => {
    if (s.mark === "line") return;
    const j = B.indexOf(s), f = pct ? "{v}%" : s.format || spec.format, top1 = stacked && j === B.length - 1;
    s.values.forEach((raw, i) => {
      const slot = spec.highlight?.series === si && spec.highlight.index === i ? "focus" : slots[si];
      const v = val(s, i), x = barX(s, i), w = bw - 8, broken = brk && brk.series === si && brk.index === i;
      const bottom = stacked ? yb(acc[i]) : zero, top = stacked ? yb(acc[i] + Math.max(0, v)) : broken ? yb(bMax) - ph * .08 : yb(v), h = bottom - top;
      if (h > .5) g += `<path class="bar c-${slot}" data-series="${si}" data-i="${i}" d="${stacked && !top1 ? `M${x},${bottom}V${top}H${x + w}V${bottom}Z` : topRounded(x, top, w, h, 6)}"/>`;
      // A bar below zero hangs from the zero line, rounded at its foot, with its value under it.
      else if (h < -.5) g += `<path class="bar c-${slot}" data-series="${si}" data-i="${i}" d="${topRounded(x, -top, w, -h, 6)}" transform="scale(1,-1)"/>`;
      // The axis break: the outlier bar is cut, and its label keeps the true value.
      if (broken) { const yk = yb(bMax * .88); g += `<path class="brk" d="M${x - 8},${yk + 12}L${x + w + 8},${yk - 4}M${x - 8},${yk + 26}L${x + w + 8},${yk + 10}"/>`; }
      // Stacked: a segment's value sits inside it, hidden when the segment is shorter than its label (spec 4.2a).
      const text = pct ? `${Math.round(v)}%` : fmt(f, raw);
      if (stacked) { if (h >= 44) t += lbl(`seg-lbl c-${slot}`, x + w / 2, (top + bottom) / 2, "mc", text); }
      else if (slot === "focus" || labelled[si] || i === n - 1) t += lbl(`v-lbl c-${slot}${labelled[si] ? " keep" : ""}`, x + w / 2, h < 0 ? top + 10 : top - 10, h < 0 ? "tc" : "bc", text);
      acc[i] += Math.max(0, v);
      tops[i] = Math.min(tops[i], top, bottom);
      pos[si][i] = [x + w / 2, Math.min(top, bottom) - 34];
    });
  });
  if (stacked && !pct) totals.forEach((v, i) => { t += lbl("v-lbl c-total keep", xc(i), yb(v) - 10, "bc", fmt(unit, v)); });
  spec.series.forEach((s, si) => {
    if (s.mark !== "line") return;
    const y = yOf(s), pts = s.values.map((v, i) => [xc(i), y(v)]), slot = slots[si];
    g += `<path class="ln c-${slot} ${s.dashed ? "dashed" : ""}" data-series="${si}" d="${pts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join("")}"/>`;
    // A line keeps its first and last values (the "from 12% to 38%" a title quotes); the ones between may drop.
    pts.forEach(([x, py], i) => { g += `<circle class="pt c-${slot}" cx="${x}" cy="${py}" r="7"/>`;
      // A value below zero on the bars' scale takes its label under the point, clear of the bars above zero.
      const under = s.values[i] < 0 && y === yb;
      t += lbl(`v-lbl on-line${under ? " under" : ""} c-${slot}${i === 0 || i === n - 1 ? " keep" : ""}`, x, under ? py + 16 : py - 16, under ? "tc" : "bc", fmt(s.format || spec.format, s.values[i])); pos[si][i] = [x, py - 40]; tops[i] = Math.min(tops[i], py); });
  });
  targets.forEach((a) => { const y = yb(a.value ?? NaN), l = annotationLabel(spec, a);
    if (!l) return;
    t += lbl("tgt", W, y, "br", `<span>${esc(l.caption)}</span><b>${esc(l.figure)}</b>`, ` data-y="${y}"`); });
  // Arrows: the narrowest span first, each level above the bars, labels and arrows it spans.
  const placed: { from: number; to: number; y: number }[] = [];
  [...arrows].sort((a, b) => span(a) - span(b)).forEach((a) => {
    const from = a.from ?? 0, to = a.to ?? 0;
    const s = a.series !== undefined ? spec.series[a.series] : stacked ? null : B.find((x) => x.color === "focus") || B[0];
    const src = annotationSeries(spec, a), ax = (i: number) => (s ? barX(s, i) + (bw - 8) / 2 : xc(i));
    const end = (i: number) => (s && src ? yb(src.values[i]) : yb(totals[i])) - 44;
    let y = Math.min(...tops.slice(from, to + 1)) - 92;
    placed.forEach((p) => { if (p.from <= to && from <= p.to) y = Math.min(y, p.y - 84); });
    placed.push({ from, to, y });
    const [x1, x2] = [ax(from), ax(to)], label = annotationLabel(spec, a);
    if (!label) return;
    g += `<path class="arrow" d="M${x1},${end(from)}V${y}H${x2}V${end(to) - 8}"/><circle class="arrow-dot" cx="${x1}" cy="${end(from)}" r="4"/>`
      + `<path class="arrow-head" d="M${x2 - 7},${end(to) - 11}L${x2},${end(to)}L${x2 + 7},${end(to) - 11}Z"/>`;
    // The figure is the hero: in the focus colour when it measures the focus series, in pos/neg for a change.
    const tone = a.type === "difference" ? (label.sign < 0 ? " neg" : " pos") : s?.color === "focus" || (!s && B.some((x) => x.color === "focus")) ? " focus" : "";
    t += lbl(`ann${tone}`, (x1 + x2) / 2, y, "mc", `<b>${esc(label.figure)}</b>${label.caption ? `<span>${esc(label.caption)}</span>` : ""}`);
  });
  markers.forEach((m) => { const p = pos[m.series]?.[m.index]; if (!p) return; const [x, y] = p;
    g += `<line class="leader" data-n="${m.n}" x1="${x}" x2="${x}" y1="${y - 26}" y2="${y + 2}"/>`;
    t += lbl("mk", x, y - 46, "mc", String(m.n), ` data-n="${m.n}"`); });
  box.innerHTML = `<svg width="${W}" height="${H}">${g}</svg>${t}`;
  thinCategories(box);
  box.querySelectorAll<HTMLElement>(".tgt").forEach((el) => placeTarget(box, el, W));
  declutter(box);
}

/* A target's label sits at an end of its line, above or below it: the first spot clear of every bar. */
function placeTarget(box: HTMLElement, el: HTMLElement, W: number) {
  const rect = plotRects(box), bars = [...box.querySelectorAll(".bar")].map(rect), y = Number(el.dataset.y);
  for (const [x, dy, a] of [[W, -10, "br"], [0, -10, "tl"], [W, 10, "tr"], [0, 10, "tc0"]] as const) {
    el.className = el.className.replace(/a-\w+/, `a-${a}`);
    Object.assign(el.style, { left: `${x}px`, top: `${y + dy}px` });
    if (!bars.some((b) => hits(rect(el), b, 6))) return;
  }
}

// Lines with dashed gridlines and big direct end labels instead of a legend.
function lines(box: HTMLElement, chart: Chart, W: number, H: number, _markers: Marker[], { slots }: SeriesColours) {
  const spec = asBars(chart);
  // The scale runs from zero, or from a round step below the lowest value when one is negative, to a round step above the highest.
  const vals = spec.series.flatMap((s) => s.values), max = Math.max(...vals), min = Math.min(0, ...vals);
  const step = niceStep((max - min) / 3), top = Math.ceil(max / step) * step, bot = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let j = Math.round(bot / step); j <= Math.round(top / step); j++) if (j || bot < 0) ticks.push(j * step);
  // Measured first, at this style's size: the right gutter holds the end labels, the left one the scale. Every line
  // starts at the first category, so a scale drawn inside the plot would sit where the lines begin.
  box.innerHTML = spec.series.map((s) => `<div class="lbl end${spec.series.length >= 5 ? " compact" : ""}"><b>${fmt(s.format || spec.format, s.values.at(-1) ?? 0)}</b><span>${esc(s.name)}</span></div>`).join("")
    + ticks.map((v) => lbl("tick", 0, 0, "tc0", fmt(spec.format, v))).join("");
  const k = box.getBoundingClientRect().width / box.clientWidth || 1, wide = (sel: string) => Math.max(0, ...[...box.querySelectorAll(sel)].map((el) => el.getBoundingClientRect().width / k));
  const P = { t: 40, r: Math.max(200, Math.ceil(wide(".end")) + 44), b: labelPx(box) + 26, l: Math.ceil(wide(".tick")) + 20 }, pw = W - P.l - P.r, ph = H - P.t - P.b, n = spec.categories.length;
  const x = (i: number) => P.l + (i / (n - 1)) * pw, y = (v: number) => P.t + ph - ((v - bot) / (top - bot)) * ph;
  let g = `<defs><linearGradient id="gA" x1="0" x2="0" y1="0" y2="1"><stop class="area-top" offset="0"/><stop class="area-bot" offset="1"/></linearGradient></defs>`, t = "";
  // Each value sits in the gutter, level with its gridline. Zero inside the plot is the zero line: drawn stronger than the gridlines and labelled like them.
  ticks.forEach((v) => { t += lbl("tick", P.l - 20, y(v), "mr", fmt(spec.format, v));
    if (v) g += `<line class="gridline" x1="${P.l}" x2="${P.l + pw}" y1="${y(v)}" y2="${y(v)}"/>`; });
  g += `<line class="base${bot < 0 ? " zero" : ""}" x1="${P.l}" x2="${P.l + pw}" y1="${y(0)}" y2="${y(0)}"/>`;
  // The first and last categories align to the plot's edges, so the last never runs into the end labels.
  spec.categories.forEach((c, i) => { t += lbl("cat", x(i), P.t + ph + 16, i === 0 ? "tc0" : i === n - 1 ? "tr" : "tc", esc(c)); });
  // End labels: stacked apart when two series end at similar values (spec 4.2a).
  // Five or more series use compact labels; all of them stay inside the plot, pushed up from the bottom if needed.
  const compact = spec.series.length >= 5, gap = compact ? 70 : 96, half = compact ? 34 : 46;
  const ends = spec.series.map((s, i) => ({ i, y: Math.max(half, y(s.values.at(-1) ?? 0)) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < gap) ends[k].y = ends[k - 1].y + gap;
  for (let k = ends.length - 1; k >= 0; k--) ends[k].y = Math.min(ends[k].y, H - half - (ends.length - 1 - k) * gap);
  const endY = Object.fromEntries(ends.map((e) => [e.i, e.y]));
  spec.series.forEach((s, si) => {
    const pts = s.values.map((v, i) => [x(i), y(v)]), d = pts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(""), slot = slots[si];
    // The fill is decoration: it never takes the pointer, so a click or right-click reaches the line under it.
    if (s.area !== false && slot === "focus") g += `<path d="${d}L${P.l + pw},${y(0)}L${P.l},${y(0)}Z" fill="url(#gA)" pointer-events="none"/>`;
    g += `<path class="ln c-${slot} ${s.dashed ? "dashed" : ""}" data-series="${si}" d="${d}"/>`;
    const [lx, ly] = pts.at(-1) ?? [0, 0];
    g += `<circle class="pt solid c-${slot}" cx="${lx}" cy="${ly}" r="10"/>`;
    t += `<div class="lbl end${compact ? " compact" : ""} c-${slot}" style="left:${lx + 32}px;top:${endY[si]}px"><b>${fmt(s.format || spec.format, s.values.at(-1) ?? 0)}</b><span>${esc(s.name)}</span></div>`;
  });
  box.innerHTML = `<svg width="${W}" height="${H}">${g}</svg>${t}`;
  thinCategories(box);
}

/* Value labels, then markers, move up (a label under a point below zero, down) until they clear everything placed before them.
   Labels clear points, other bars and earlier labels; markers also clear the line itself.
   A moved marker keeps its leader down to the bar. */
function declutter(box: HTMLElement) {
  const rect = plotRects(box), placed = [...box.querySelectorAll(".pt, .ann, .tgt")].map(rect), line: Rect[] = [];
  const bars = [...box.querySelectorAll(".bar")].map(rect);
  box.querySelectorAll<SVGGeometryElement>(".ln, .arrow").forEach((ln) => { for (let d = 0, L = ln.getTotalLength(); d <= L; d += 12) {
    const p = ln.getPointAtLength(d); line.push({ l: p.x - 3, r: p.x + 3, t: p.y - 3, b: p.y + 3 }); } });
  const settle = (el: HTMLElement, gap: number, obstacles: Rect[], dir = -1) => {
    let r = rect(el), moved = 0;
    for (let n = 0; n < 40; n++) {
      const hit = obstacles.find((o) => hits(r, o, gap));
      if (!hit) break;
      const d = dir < 0 ? r.b - hit.t + gap : hit.b - r.t + gap;
      el.style.top = `${parseFloat(el.style.top) + dir * d}px`; moved += d; r = { ...r, t: r.t + dir * d, b: r.b + dir * d };
    }
    placed.push(r);
    return moved;
  };
  const cx = (r: Rect) => (r.l + r.r) / 2, rank = (el: Element) => (el.classList.contains("c-focus") ? 2 : el.classList.contains("keep") ? 1 : 0);
  [...box.querySelectorAll<HTMLElement>(".v-lbl")].sort((a, b) => rank(b) - rank(a)).forEach((el) => {
    // A bar label may touch its own bar; a line label clears every bar.
    const r = rect(el), mine = (b: Rect) => !el.classList.contains("on-line") && b.l <= cx(r) && cx(r) <= b.r;
    const obstacles = [...placed, ...bars.filter((b) => !mine(b))];
    // A context value that is not required (spec C4) is dropped rather than floated away from its bar.
    if (!rank(el) && obstacles.some((o) => hits(r, o, 4))) el.remove();
    else settle(el, 4, obstacles, el.classList.contains("under") ? 1 : -1);
  });
  box.querySelectorAll<HTMLElement>(".mk").forEach((mk) => { const moved = settle(mk, 6, [...placed, ...bars, ...line]);
    const ld = box.querySelector(`.leader[data-n="${mk.dataset.n}"]`); if (moved && ld) ld.setAttribute("y1", String(Number(ld.getAttribute("y1")) - moved)); });
}
