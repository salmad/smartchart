/* Fitters: they measure a mounted component and set what CSS cannot know (column widths, icon stacking, picture sizes,
   shrinking values, the floor two halves share). `root` is what holds the components (a slide, or a doc figure's canvas);
   `k` is its scale, its drawn width over its design width, so measurements read in design pixels. */
import { createElement } from "lucide";
import { iconNode } from "./icons.js";

/* Icons: lucide's createIcons scans the whole document; this does the same replacement (same
   attributes and classes) for the components just mounted only. */
export function drawIcons(root: HTMLElement): void {
  root.querySelectorAll("i[data-lucide]").forEach((el) => {
    const name = el.getAttribute("data-lucide") ?? "", node = iconNode(name);
    if (!node) return;
    const [tag, attrs, children] = node;
    el.replaceWith(createElement([tag, { ...attrs, "data-lucide": name, "stroke-width": 1.5, class: `lucide lucide-${name}` }, children]));
  });
}

/** L1: the smallest share of a table the label column takes; short labels (a price, a limit) take no more than they need. */
export const LABEL_MIN = .12;
/* L1: the label column takes its natural width within 12–40%; fixed layout splits the rest equally. A column of
   bullets takes a double share. Where equal columns would wrap a cell or heading, the widths lean towards fewer
   lines, a preference rather than a rule (rows of two lines are fine, they only cost height): a column that fits on
   one line in less than its share takes just that, and the room goes to the columns that wrap; when every column
   fits on one line, each takes its width plus an even part of what is left (class fitted). Every table in the root
   (a pair can have two).
   Group rows span the table, so they are not measured. A group column comes first and takes its longest heading on
   one line. A doc's table (`wrap`) is sized from its contents instead (sizeDocTable). */
export function sizeTable(root: HTMLElement, k: number): void {
  root.querySelectorAll<HTMLElement>(".tbl").forEach((tbl) => {
    const cols = [...tbl.querySelectorAll<HTMLElement>("col")], grp = tbl.classList.contains("by-group") ? 1 : 0, col = cols[grp];
    if (!col) return;
    cols.forEach((c) => { c.style.width = ""; });
    tbl.classList.remove("fitted", "measuring", "line-measure");
    if (tbl.classList.contains("wrap")) { sizeDocTable(root, tbl, cols, k); return; }
    const w = tbl.clientWidth;
    const heads = Math.max(0, ...[...tbl.querySelectorAll("td.grp > span")].map((el) => el.getBoundingClientRect().width / k));
    const g = grp ? Math.min(1, (heads + 28) / w) : 0;
    if (grp) cols[0].style.width = `${(g * 100).toFixed(2)}%`;
    tbl.classList.add("measuring");
    const natural = Math.max(...[...tbl.querySelectorAll(`tr:not(.group) > :nth-child(${grp + 1})`)].map((c) => c.scrollWidth));
    // Every column on one line, unconstrained: its heading's cell is as wide as the column.
    tbl.classList.add("line-measure");
    const line = [...tbl.querySelectorAll("thead th")].map((th) => th.getBoundingClientRect().width / k);
    tbl.classList.remove("measuring", "line-measure");
    // +2px: at exactly its natural width, subpixel rounding can wrap the label.
    const share = Math.min(.4, Math.max(LABEL_MIN, (natural + 2) / w));
    col.style.width = `${(share * 100).toFixed(2)}%`;
    // A column of bullets explains positions: it takes a double share of the rest, so its bullets keep to a line or two.
    const data = cols.slice(grp + 1), bul = new Set([...tbl.querySelectorAll("td.has-bul")].map((td) => (td as HTMLTableCellElement).cellIndex - grp - 1));
    // Pitch hides bullets, so its columns stay equal.
    const shares = data.map((_, j) => (bul.has(j) && !root.classList.contains("style-pitch") ? 2 : 1)), total = shares.reduce((a, b) => a + b, 0);
    const room = 1 - g - share, need = data.map((_, j) => (line[grp + 1 + j] ?? 0) + 2);
    const fits = data.map((_, j) => need[j] <= room * w * shares[j] / total);
    if (!bul.size && fits.some((f) => !f)) {
      tbl.classList.add("fitted");
      const spare = room * w - need.reduce((a, b) => a + b, 0);
      // Every column on one line: each its width and an even part of the rest.
      if (spare >= 0) { data.forEach((c, j) => { c.style.width = `${((need[j] + spare / data.length) / w * 100).toFixed(2)}%`; }); return; }
      // Some text wraps anyway: the short columns take their one-line width, the wrapping ones share the rest evenly.
      const short = data.reduce((a, _, j) => a + (fits[j] ? need[j] : 0), 0), wrapping = fits.filter((f) => !f).length;
      data.forEach((c, j) => { c.style.width = `${((fits[j] ? need[j] : (room * w - short) / wrapping) / w * 100).toFixed(2)}%`; });
      return;
    }
    if (!grp && total === data.length) return;
    data.forEach((c, j) => { c.style.width = `${(room * shares[j] / total * 100).toFixed(2)}%`; });
  });
}

/** A doc table's column that never wraps: its widest cell on one line is no wider than this (design px). */
const SHORT = 240;
/** The label column's (and a group column's) most of the table, and of the visible frame when the table scrolls. */
const LABEL_MAX = .28, GROUP_MAX = .18, LABEL_VIEW = .4;
/** The most of the visible frame the columns that stick (group and label) take together. */
const STUCK_VIEW = .5;
/** A wrapping column's floor: this share of its one-line width, so its longest cell takes about two lines. */
const FOLD = .55;
/** How much of its fold a column gives before the canvas widens. */
const GIVE = .25;

/* A doc table: no height budget, so every column is sized from its contents, as a consultant would. Each column is
   measured twice, cells and heading together (group rows left out): at its narrowest (its longest word, mark or pill,
   and its heading on one line) and on one line. A short column (a status, Yes/No, a bare mark) takes its one-line
   width; the label column folds to about two lines, at most 28% of the table; a column of words gets at least what
   keeps its longest cell to about two lines, and the rest goes to the columns of words by how much they hold. No column
   is ever narrower than its narrowest, so nothing spills into its neighbour: when the floors are wider than the
   table, the canvas widens (--w on the figure) and its frame scrolls. The group column's width is --grp-w (the
   second sticky column starts there). */
function sizeDocTable(root: HTMLElement, tbl: HTMLElement, cols: HTMLElement[], k: number): void {
  const grp = tbl.classList.contains("by-group") ? 1 : 0, n = cols.length;
  const measure = (cls: string) => { tbl.classList.add("col-measure", cls);
    const out = [...tbl.querySelectorAll("thead th")].map((th) => th.getBoundingClientRect().width / k);
    tbl.classList.remove("col-measure", cls); return out; };
  const min = measure("col-min"), max = measure("col-max").map((m, j) => Math.max(m, min[j] ?? 0) + 2);
  if (min.length !== n) return;
  const lab = grp, fig = root.classList.contains("fig") ? root : null;
  const view = (fig?.parentElement?.clientWidth ?? 0) / k;
  const plan = (W: number) => {
    const cap = (share: number) => Math.min(share * W, view ? LABEL_VIEW * view : Infinity);
    const fold = (j: number) => Math.max(min[j], Math.min(max[j], FOLD * max[j]));
    const width = max.map((m, j) => j === lab ? Math.max(min[j], Math.min(fold(j), cap(LABEL_MAX)))
      : j < lab ? Math.max(min[j], Math.min(fold(j), cap(GROUP_MAX)))
      : m <= SHORT ? m : fold(j));
    let spare = W - width.reduce((a, b) => a + b, 0);
    // A little short: the folding columns give up to a quarter each (never under their narrowest) before the canvas
    // widens, so a table does not scroll for a few pixels.
    if (spare < 0) {
      const give = width.map((w, j) => (j <= lab || max[j] > SHORT ? Math.max(0, w - Math.max(min[j], (1 - GIVE) * w)) : 0)), all = give.reduce((a, b) => a + b, 0);
      const f = Math.min(1, -spare / (all || 1));
      width.forEach((_, j) => { width[j] -= give[j] * f; }); spare += all * f;
    }
    // The columns of words grow towards one line, each by how much it holds; then the label column, to its cap.
    const grow = (js: number[], top: (j: number) => number) => {
      for (let open = js.filter((j) => width[j] < top(j)); spare > .5 && open.length; open = open.filter((j) => width[j] < top(j))) {
        const sum = open.reduce((a, j) => a + max[j], 0), part = spare;
        open.forEach((j) => { const add = Math.min(top(j) - width[j], part * max[j] / sum); width[j] += add; spare -= add; });
      }
    };
    grow(width.map((_, j) => j).filter((j) => j > lab && max[j] > SHORT), (j) => max[j]);
    grow([lab], (j) => Math.max(width[j], Math.min(max[j], cap(LABEL_MAX))));
    // Still room: every data column shares it evenly (the table fills its width).
    if (spare > .5) { const data = width.map((_, j) => j).filter((j) => j > lab); data.forEach((j) => { width[j] += spare / data.length; }); spare = 0; }
    return { width, over: -spare };
  };
  let W = tbl.clientWidth, p = plan(W);
  // The floors are wider than the table: widen the canvas by what is missing (twice at most: the table may be a part of it).
  for (let i = 0; i < 2 && fig && p.over > .5; i++) {
    fig.style.setProperty("--w", `${fig.offsetWidth + p.over / (W / fig.offsetWidth)}px`);
    W = tbl.clientWidth; p = plan(W);
  }
  const total = p.width.reduce((a, b) => a + b, 0);
  cols.forEach((c, j) => { c.style.width = `${(p.width[j] / total * 100).toFixed(3)}%`; });
  // Both the group and the label column stick while they take at most half of what shows; past that (a phone) only
  // the label column does, sliding over the groups.
  const g = grp ? p.width[0] / total * W : 0, both = !!grp && (!view || g + p.width[1] / total * W <= STUCK_VIEW * view);
  tbl.classList.toggle("stick-grp", both);
  if (both) tbl.style.setProperty("--grp-w", `${g.toFixed(1)}px`); else tbl.style.removeProperty("--grp-w");
}

/* Header icons sit inline; if any icon and its label do not fit across their column, every icon in that table goes
   above its label (one look per table). */
export function stackIcons(root: HTMLElement, k: number): void {
  root.querySelectorAll<HTMLElement>(".tbl").forEach((tbl) => {
    // Icons are drawn later (drawIcons), so an icon counts as its fixed 22px and 10px gap; the label is measured.
    const over = (th: HTMLElement) => { const cs = getComputedStyle(th), room = th.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return (th.querySelector(":scope > span")?.getBoundingClientRect().width ?? 0) / k + 32 > room + 1; };
    if ([...tbl.querySelectorAll<HTMLElement>("thead th.has-ic")].some(over)) tbl.classList.add("ic-above");
  });
}

/* L5 in a pair: the two halves share one floor, the chart's plot bottom (its baseline) when a half is a chart, else the
   bottom of the taller half. Every other half meets it: a table's rows grow, points become equal bands, a number sits on
   it. A half never shrinks below its natural height (the fit checks report that). Runs after the charts are drawn. */
export function alignHalves(root: HTMLElement, k: number): void {
  const pair = root.querySelector<HTMLElement>(":scope > .pair");
  if (!pair) return;
  const R = root.getBoundingClientRect(), y = (v: number) => (v - R.top) / k;
  const halves = [...pair.querySelectorAll<HTMLElement>(":scope > .half")];
  const body = (h: HTMLElement) => h.querySelector<HTMLElement>(":scope > .tbl, :scope > .bullets.points, :scope > .half-num");
  // A chart's floor is its baseline (the horizontal base line), not the plot box, which also holds the category labels.
  const baseline = (plot: HTMLElement) => {
    const line = [...plot.querySelectorAll<SVGLineElement>("line.base")].find((l) => l.getAttribute("y1") === l.getAttribute("y2"));
    return y((line ?? plot).getBoundingClientRect().bottom);
  };
  const plots = halves.map((h) => h.querySelector<HTMLElement>(".plot")).filter((p): p is HTMLElement => !!p);
  // Without a chart: the taller half's bottom, grown by up to half its height towards the body's bottom (L5, as a table).
  const bodies = halves.map(body).filter((b): b is HTMLElement => !!b), tallest = Math.max(0, ...bodies.map((b) => b.getBoundingClientRect().height / k));
  const floor = plots.length ? Math.max(...plots.map(baseline))
    : Math.min(y(pair.getBoundingClientRect().bottom), Math.max(...bodies.map((b) => y(b.getBoundingClientRect().top))) + tallest * 1.5);
  for (const h of halves) {
    const b = body(h);
    // A doc's table (a figure canvas) keeps its rows' height: its cells hang from the top, so stretching opens gaps.
    if (!b || h.querySelector(".plot") || (b.matches(".tbl") && root.classList.contains("fig"))) continue;
    const top = y(b.getBoundingClientRect().top), natural = b.getBoundingClientRect().height / k;
    if (floor - top > natural + 1) b.style.height = `${floor - top}px`;
  }
}

/* A screenshot is never cropped: it is fitted whole inside its area (its aspect is in the file name, so this needs no
   load), at the top of the area like a chart; centred across a full-width slide, from the left beside notes. */
export function fitPictures(root: HTMLElement, k: number): void {
  root.querySelectorAll<HTMLElement>(".pic.k-screenshot").forEach((fig) => {
    const area = fig.getBoundingClientRect(), a = parseFloat(fig.style.getPropertyValue("--a")) || 1.6;
    const W = area.width / k, H = area.height / k, w = Math.min(W, H * a);
    const img = fig.querySelector("img");
    if (img) { img.style.width = `${w}px`; img.style.height = `${w / a}px`; }
  });
}

/* Big values in a row shrink together (to 75% at most) so the widest fits. */
export function fitValues(root: HTMLElement): void {
  for (const sel of [".cards.value .v", ".big-v"]) {
    const els = [...root.querySelectorAll<HTMLElement>(sel)];
    const k = Math.min(1, ...els.map((e) => e.clientWidth / e.scrollWidth));
    if (k < 1) els.forEach((e) => { e.style.fontSize = `${parseFloat(getComputedStyle(e).fontSize) * Math.max(k, .75)}px`; });
  }
}

/** Target lines on bars columns: each `.tbl-target` (in its column's header, `--at` its share of the bar track) is placed
    over the bars, from under the header to the last row's bottom. After the table has grown: the line follows the rows. */
export function drawTargets(root: HTMLElement, k: number): void {
  root.querySelectorAll<HTMLElement>(".tbl th.has-target > .tbl-target").forEach((line) => {
    const th = line.parentElement as HTMLTableCellElement, tbl = th.closest("table");
    const rows = tbl ? [...tbl.querySelectorAll<HTMLTableRowElement>("tbody tr:not(.group)")] : [];
    const track = rows.map((r) => r.cells[th.cellIndex]?.querySelector<HTMLElement>(":scope > .cbar")).find((x) => x);
    if (!track || !rows.length) return;
    const at = parseFloat(getComputedStyle(line).getPropertyValue("--at")) || 0;
    const H = th.getBoundingClientRect(), T = track.getBoundingClientRect(), last = rows[rows.length - 1].getBoundingClientRect();
    line.style.left = `${(T.left - H.left + (T.width * at) / 100) / k}px`;
    line.style.top = `${H.height / k}px`;
    line.style.height = `${(last.bottom - H.bottom) / k}px`;
  });
}
