/* A diagram's geometry, read off the parsed SVG, and the checks that need no browser: overlaps, frame edges, links
   through parts, labels on things, anything outside the frame, a missing legend, density, and text fit estimated
   from character counts (the browser measures it exactly: slides/lints.ts diagramIssuesAt). Checks warn, never
   rewrite. Messages are the contract in specs/001-agent-drawn-diagrams/contracts/check-messages.md. */
import { hasClass, textOf, type SvgNode } from "./diagram-svg.js";
import type { DiagramEm, Size } from "./diagram-frames.js";

export interface Rect { x: number; y: number; w: number; h: number }
export type Pt = [number, number];
export type ShapeKind = "box" | "group" | "lane";
/** A part: its rect, its first text (for messages), the innermost group or lane around it, its tone. */
export interface Shape { kind: ShapeKind; rect: Rect; name: string; parent: number | null; tone: string | null; legend: boolean }
/** A link: its polylines (a path's subpaths are separate), whether it is two-way, the part it starts from. */
export interface Link { parts: Pt[][]; both: boolean; from: number | null; step?: boolean }
/** A text's estimated box; `owner` is the box, group or lane it is written in. */
export interface TextBox { owner: number | null; at: Rect; text: string; cls: string; legend: boolean }
export interface Geometry { shapes: Shape[]; links: Link[]; texts: TextBox[]; legend: boolean }

/** Density: more than these reads as a wall of boxes (tuned on the starters). */
export const DIAGRAM_LIMITS = { boxes: 12, links: 8, tones: 3 } as const;
/** Server estimate of a character's width, in em. */
export const AVG_CHAR = 0.55;
/** Space a box keeps between its edge and its text. */
export const TEXT_PAD = 16;
/** A link touches the parts within this of its ends. */
const TOUCH = 4;
const TONES = ["tone-focus", "tone-2", "tone-3", "tone-outline"];

const num = (v: string | undefined) => (v === undefined ? 0 : Number(v) || 0);
const translate = (n: SvgNode): Pt => {
  const m = /translate\(\s*(-?[\d.]+)(?:\s*[,\s]\s*(-?[\d.]+))?\s*\)/.exec(n.attrs.transform ?? "");
  return m ? [Number(m[1]), Number(m[2] ?? 0)] : [0, 0];
};
const kindOf = (n: SvgNode): ShapeKind | null => (n.tag !== "g" ? null : hasClass(n, "box") ? "box" : hasClass(n, "group") ? "group" : hasClass(n, "lane") ? "lane" : null);
const isEl = (c: SvgNode | string): c is SvgNode => typeof c !== "string";
const firstText = (n: SvgNode): SvgNode | null => {
  for (const c of n.children.filter(isEl)) { if (c.tag === "text") return c; const t = c.tag === "g" ? firstText(c) : null; if (t) return t; }
  return null;
};
/** A chip sets its title at the line size. */
const sizeOf = (cls: string, em: DiagramEm, chip = false) => (chip && cls === "title" ? em.line : cls === "title" || cls === "op" ? em.title : cls === "label" ? em.label : em.line);

/** The vertices of a path's M/L/H/V/Z commands, one polyline per subpath. */
export function pathParts(d: string): Pt[][] {
  const parts: Pt[][] = [], tokens = d.match(/[MLHVZ]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
  let cmd = "", cur: Pt = [0, 0], part: Pt[] = [];
  for (let i = 0; i < tokens.length;) {
    if (/[MLHVZ]/i.test(tokens[i])) { cmd = tokens[i++].toUpperCase(); if (cmd === "Z" && part.length) { part.push(part[0]); cur = part[0]; } continue; }
    const n = (k: number) => Number(tokens[i + k]);
    if (cmd === "M") { if (part.length > 1) parts.push(part); cur = [n(0), n(1)]; part = [cur]; i += 2; cmd = "L"; }
    else if (cmd === "L") { cur = [n(0), n(1)]; part.push(cur); i += 2; }
    else if (cmd === "H") { cur = [n(0), cur[1]]; part.push(cur); i += 1; }
    else if (cmd === "V") { cur = [cur[0], n(0)]; part.push(cur); i += 1; }
    else i += 1;
  }
  if (part.length > 1) parts.push(part);
  return parts;
}

/** Shapes, links and texts, in frame coordinates (translate-only transforms applied down the tree). */
export function readGeometry(nodes: SvgNode[], em: DiagramEm): Geometry {
  const g: Geometry = { shapes: [], links: [], texts: [], legend: false };
  type Ctx = { off: Pt; owner: number | null; anchor: string; baseline: string; legend: boolean; chip: boolean };
  const visit = (n: SvgNode, ctx: Ctx) => {
    const [tx, ty] = translate(n), off: Pt = [ctx.off[0] + tx, ctx.off[1] + ty];
    const here: Ctx = { ...ctx, off, anchor: n.attrs["text-anchor"] ?? ctx.anchor, baseline: n.attrs["dominant-baseline"] ?? ctx.baseline };
    if (n.tag === "g" && hasClass(n, "legend")) { g.legend = true; here.legend = true; }
    if (n.tag === "g" && hasClass(n, "chip")) here.chip = true;
    const kind = kindOf(n);
    if (kind) {
      const r = n.children.filter(isEl).find((c) => c.tag === "rect");
      if (r) {
        const [rx, ry] = translate(r), t = firstText(n);
        g.shapes.push({ kind, rect: { x: off[0] + rx + num(r.attrs.x), y: off[1] + ry + num(r.attrs.y), w: num(r.attrs.width), h: num(r.attrs.height) },
          name: t ? textOf(t).trim() : "", parent: null, tone: TONES.find((c) => hasClass(n, c)) ?? null, legend: here.legend });
        here.owner = g.shapes.length - 1;
      }
    }
    if (n.tag === "text") {
      const cls = ["title", "line", "label", "op"].find((c) => hasClass(n, c)) ?? "line", size = sizeOf(cls, em, here.chip), text = textOf(n);
      const w = text.length * AVG_CHAR * size, x = off[0] + num(n.attrs.x) + num(n.attrs.dx), y = off[1] + num(n.attrs.y) + num(n.attrs.dy);
      const left = here.anchor === "middle" ? x - w / 2 : here.anchor === "end" ? x - w : x;
      const top = ["central", "middle"].includes(here.baseline) ? y - size / 2 : here.baseline === "hanging" ? y : y - 0.8 * size;
      g.texts.push({ owner: here.owner, at: { x: left, y: top, w, h: size }, text: text.trim(), cls, legend: here.legend });
      return;
    }
    if (hasClass(n, "link")) {
      const o = (p: Pt): Pt => [p[0] + off[0], p[1] + off[1]];
      const parts = n.tag === "line" ? [[[num(n.attrs.x1), num(n.attrs.y1)], [num(n.attrs.x2), num(n.attrs.y2)]] as Pt[]]
        : n.tag === "polyline" ? [(n.attrs.points ?? "").split(/[\s,]+/).filter(Boolean).map(Number).reduce<Pt[]>((a, v, i, all) => (i % 2 ? a : [...a, [v, all[i + 1]]]), [])]
        : pathParts(n.attrs.d ?? "");
      g.links.push({ parts: parts.map((p) => p.map(o)), both: hasClass(n, "both"), from: null, step: hasClass(n, "step") });
    }
    n.children.filter(isEl).forEach((c) => visit(c, here));
  };
  nodes.forEach((n) => visit(n, { off: [0, 0], owner: null, anchor: "start", baseline: "auto", legend: false, chip: false }));
  // A part belongs to the innermost group or lane whose rect holds it.
  g.shapes.forEach((s, i) => {
    let best: number | null = null;
    g.shapes.forEach((o, j) => { if (j !== i && o.kind !== "box" && contains(o.rect, s.rect) && (best === null || area(o.rect) < area(g.shapes[best].rect))) best = j; });
    s.parent = best;
  });
  g.links.forEach((l) => {
    const p = l.parts[0]?.[0], touched = p ? g.shapes.map((s, i) => [s, i] as const).filter(([s]) => s.kind !== "lane" && touches(s, p)) : [];
    const pick = touched.find(([s]) => s.kind === "box") ?? touched[0];
    l.from = pick ? pick[1] : null;
  });
  return g;
}

const area = (r: Rect) => r.w * r.h;
const contains = (o: Rect, r: Rect, eps = 0.5) => r.x >= o.x - eps && r.y >= o.y - eps && r.x + r.w <= o.x + o.w + eps && r.y + r.h <= o.y + o.h + eps;
const overlap = (a: Rect, b: Rect, eps = 0.5) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > eps && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > eps;
const distToRect = (r: Rect, [x, y]: Pt) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
const distToBorder = (r: Rect, p: Pt) => {
  const [x, y] = p;
  return distToRect(r, p) > 0 ? distToRect(r, p) : Math.min(x - r.x, r.x + r.w - x, y - r.y, r.y + r.h - y);
};
/** A box is touched by a point within 4px of it; a group or lane only by a point near its border. */
const touches = (s: Shape, p: Pt) => (s.kind === "box" ? distToRect(s.rect, p) : distToBorder(s.rect, p)) <= TOUCH;

/** Does the segment pass through the rect's interior (Liang–Barsky, clipped length past a hair)? */
function throughInterior(a: Pt, b: Pt, r: Rect, eps = 0.5): boolean {
  const x0 = r.x + eps, x1 = r.x + r.w - eps, y0 = r.y + eps, y1 = r.y + r.h - eps;
  if (x1 <= x0 || y1 <= y0) return false;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return (t1 - t0) * Math.hypot(dx, dy) > eps;
}
/** Where two segments cross (parallel ones never do). */
function crossing(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] : null;
}
const borders = (r: Rect): [Pt, Pt][] => {
  const a: Pt = [r.x, r.y], b: Pt = [r.x + r.w, r.y], c: Pt = [r.x + r.w, r.y + r.h], d: Pt = [r.x, r.y + r.h];
  return [[a, b], [b, c], [c, d], [d, a]];
};
const segments = (l: Link) => l.parts.flatMap((p) => p.slice(1).map((q, i) => [p[i], q] as [Pt, Pt]));

/** How a message names a part: by its first text, else by kind and position. */
const nameOf = (s: Shape) => (s.name ? `${s.kind} '${s.name}'` : `${s.kind} at ${Math.round(s.rect.x)},${Math.round(s.rect.y)}`);
const linkName = (g: Geometry, l: Link) => {
  const s = l.from !== null ? g.shapes[l.from] : null, p = l.parts[0]?.[0] ?? [0, 0];
  return s?.name ? `link from '${s.name}'` : s ? `link from ${nameOf(s)}` : `link at ${Math.round(p[0])},${Math.round(p[1])}`;
};

/** Every check that reads coordinates alone, as warning messages. */
export function diagramChecks(g: Geometry, frame: Size): string[] {
  const out: string[] = [], say = (m: string) => { if (!out.includes(m)) out.push(m); };
  const parts = g.shapes.map((s, i) => [s, i] as const).filter(([s]) => !s.legend);

  // Parts: two boxes never overlap; a part is wholly inside a group or lane, or wholly outside it.
  for (const [a, i] of parts) for (const [b, j] of parts) {
    if (j <= i || !overlap(a.rect, b.rect)) continue;
    const [inner, outer] = contains(b.rect, a.rect) ? [a, b] : contains(a.rect, b.rect) ? [b, a] : [null, null];
    if (outer && outer.kind !== "box") continue;
    if (a.kind === "box" && b.kind === "box" || inner) say(`${nameOf(a)} overlaps ${nameOf(b)}`);
    else if (a.kind === "lane" && b.kind === "lane") say(`${nameOf(a)} overlaps ${nameOf(b)}`);
    else { const [x, y] = a.kind === "box" || area(a.rect) < area(b.rect) ? [a, b] : [b, a]; say(`${nameOf(x)} crosses the edge of ${nameOf(y)}`); }
  }

  // Links: never through a box they do not start or end on; across a group's frame only where they start or end.
  for (const l of g.links) {
    const ends = l.parts.flatMap((p) => [p[0], p[p.length - 1]]), segs = segments(l);
    for (const [s] of parts) {
      if (s.kind === "lane") continue;
      if (s.kind === "box") {
        if (!ends.some((p) => touches(s, p)) && segs.some(([a, b]) => throughInterior(a, b, s.rect))) say(`${linkName(g, l)} crosses ${nameOf(s)}`);
        continue;
      }
      const cut = segs.some(([a, b]) => borders(s.rect).some(([c, d]) => { const x = crossing(a, b, c, d); return x && !ends.some((e) => Math.hypot(e[0] - x[0], e[1] - x[1]) <= TOUCH); }));
      if (cut) say(`${linkName(g, l)} crosses ${nameOf(s)}`);
    }
  }

  out.push(...textChecks(g).filter((m) => !out.includes(m)));

  // The frame: every part, link and free text inside it.
  const inFrame = (r: Rect) => r.x >= -1 && r.y >= -1 && r.x + r.w <= frame.w + 1 && r.y + r.h <= frame.h + 1;
  const where = `the frame (${frame.w}×${frame.h})`;
  for (const [s] of parts) if (!inFrame(s.rect)) say(`${s.name ? `'${s.name}'` : nameOf(s)} is outside ${where}`);
  for (const l of g.links) if (l.parts.flat().some(([x, y]) => !inFrame({ x, y, w: 0, h: 0 }))) say(`${linkName(g, l)} is outside ${where}`);
  for (const t of g.texts) if ((t.owner === null || t.legend) && !inFrame(t.at)) say(`'${t.text}' is outside ${where}`);

  // A step is one straight hop between neighbours: its chevron sits in the middle of that line.
  for (const l of g.links) if (l.step && (l.parts.length !== 1 || l.parts[0].length !== 2)) say(`${linkName(g, l)}: a step is one straight line`);

  // Colour: two or more tones need a legend, unless steps alone join the parts: then the order explains them. Density.
  const tones = new Set(parts.map(([s]) => s.tone).filter(Boolean)), sequence = g.links.length > 0 && g.links.every((l) => l.step);
  if (tones.size >= 2 && !g.legend && !sequence) say(`${tones.size} tones and no legend`);
  const boxes = parts.filter(([s]) => s.kind === "box").length;
  if (boxes > DIAGRAM_LIMITS.boxes) say(`${boxes} boxes; at most ${DIAGRAM_LIMITS.boxes}. Split the diagram or merge boxes.`);
  if (g.links.length > DIAGRAM_LIMITS.links) say(`${g.links.length} links; at most ${DIAGRAM_LIMITS.links}. Split the diagram or drop the links the reader can infer.`);
  return out;
}

/** The checks that depend on text size: fit inside its part, and labels in clear space. The server runs them on
    estimated text boxes; the browser on measured ones (slides/lints.ts), with the same wording. */
export const textChecks = (g: Geometry): string[] => textIssues(g).map((x) => x.msg);

/** textChecks with the text each message is about (its index in `g.texts`), so the editor can mark that label. */
export function textIssues(g: Geometry): { msg: string; text: number }[] {
  const out: { msg: string; text: number }[] = [], say = (msg: string, text: number) => { if (!out.some((x) => x.msg === msg)) out.push({ msg, text }); };
  const parts = g.shapes.filter((s) => !s.legend);
  // Text fit: a box's, group's or lane's text stays inside it, clear of its sides.
  g.texts.forEach((t, i) => {
    if (t.owner === null || t.legend) return;
    const s = g.shapes[t.owner], r = s.rect;
    const right = t.at.x + t.at.w - (r.x + r.w - TEXT_PAD), left = r.x + TEXT_PAD - t.at.x;
    if (right > 0.5) say(`${nameOf(s)}: text runs ${Math.ceil(right)}px past its right edge`, i);
    else if (left > 0.5) say(`${nameOf(s)}: text runs ${Math.ceil(left)}px past its left edge`, i);
    if (t.at.y + t.at.h - (r.y + r.h) > 0.5) say(`${nameOf(s)}: text runs ${Math.ceil(t.at.y + t.at.h - r.y - r.h)}px past its bottom edge`, i);
  });

  // Labels: in clear space, never on a box, a link or another label.
  const labels = g.texts.map((t, i) => ({ t, i })).filter(({ t }) => t.cls === "label" && (t.owner === null || g.shapes[t.owner].kind !== "box"));
  labels.forEach(({ t, i }, j) => {
    for (const s of parts) if (s.kind === "box" && overlap(t.at, s.rect)) say(`label '${t.text}' overlaps ${nameOf(s)}`, i);
    labels.slice(j + 1).forEach(({ t: u }) => { if (overlap(t.at, u.at)) say(`label '${t.text}' overlaps label '${u.text}'`, i); });
    if (g.links.some((l) => segments(l).some(([a, b]) => throughInterior(a, b, t.at, 0)))) say(`label '${t.text}' overlaps a link`, i);
  });
  return out;
}
