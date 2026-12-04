/* A diagram on the page: the agent's SVG, parsed and written back out (never inserted raw), in a frame drawn 1:1 at
   its slot's size. Classes are prefixed `dg-` on the way out so slide and doc styles (.title, .label, .legend) never
   reach in; components.css styles them from the theme. Arrowheads come from a marker the renderer owns, with an id
   unique to this diagram, set on each link by its classes; a step draws a chevron instead of a head. */
import type { Diagram } from "../types.js";
import type { Size } from "./diagram-frames.js";
import { pathParts } from "./diagram-geometry.js";
import { hasClass, isEditableText, parseDiagram, serializeDiagram, textOf, walk, type SvgNode } from "./diagram-svg.js";
import { esc } from "./text.js";

/** A short, stable id from the diagram's place and contents (FNV-1a), so two diagrams on one page never share markers. */
const hash = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); };

/** The tree as the page draws it: prefixed classes, markers on the links, and each editable text's edit path
    (`${path}.text[i]`, counted in document order as diagramTexts counts them). */
function forPage(nodes: SvgNode[], head: string, path: string): SvgNode[] {
  let i = 0;
  const copy = (n: SvgNode): SvgNode[] => {
    const attrs: Record<string, string> = { ...n.attrs };
    if (isEditableText(n)) { attrs["data-path"] = `${path}.text[${i++}]`; attrs["data-kind"] = "esc"; }
    if (attrs.class) attrs.class = attrs.class.split(/\s+/).filter(Boolean).map((c) => `dg-${c}`).join(" ");
    const step = hasClass(n, "link") && hasClass(n, "step");
    if (hasClass(n, "link") && !hasClass(n, "plain") && !step) {
      if (hasClass(n, "both")) attrs["marker-start"] = `url(#${head})`;
      attrs["marker-end"] = `url(#${head})`;
    }
    const out: SvgNode = { tag: n.tag, attrs, children: n.children.flatMap<SvgNode | string>((c) => (typeof c === "string" ? [c] : copy(c))) };
    // A step keeps its (unstroked) line, so the checks still read it, and draws a chevron in the middle of it.
    const v = step ? chevron(n) : null;
    return v ? [out, { tag: "path", attrs: { class: "dg-chevron", d: v }, children: [] }] : [out];
  };
  return nodes.flatMap(copy);
}

/** A step's chevron: 22 wide and 10 deep, pointing along the line from its first point to its last. */
function chevron(n: SvgNode): string | null {
  const a = Number, pts = n.tag === "line" ? [[a(n.attrs.x1 ?? 0), a(n.attrs.y1 ?? 0)], [a(n.attrs.x2 ?? 0), a(n.attrs.y2 ?? 0)]]
    : n.tag === "polyline" ? (n.attrs.points ?? "").split(/[\s,]+/).filter(Boolean).map(Number).reduce<number[][]>((acc, v, k, all) => (k % 2 ? acc : [...acc, [v, all[k + 1]]]), [])
    : pathParts(n.attrs.d ?? "")[0] ?? [];
  if (pts.length < 2) return null;
  const [x0, y0] = pts[0], [x1, y1] = pts[pts.length - 1], len = Math.hypot(x1 - x0, y1 - y0);
  if (!len) return null;
  const ux = (x1 - x0) / len, uy = (y1 - y0) / len, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, f = (v: number) => String(+v.toFixed(2) || 0);
  const bx = mx - ux * 5, by = my - uy * 5, px = -uy * 11, py = ux * 11;
  return `M${f(bx + px)} ${f(by + py)}L${f(mx + ux * 5)} ${f(my + uy * 5)}L${f(bx - px)} ${f(by - py)}`;
}

/** The name a screen reader hears: the diagram's <title> or <desc>, else its first group or box title. */
function nameOf(nodes: SvgNode[]): string {
  let out = "";
  walk(nodes, (n) => { if (!out && (n.tag === "title" || n.tag === "desc" || (n.tag === "text" && hasClass(n, "title")))) out = textOf(n).trim(); });
  return out || "Diagram";
}

/** `path` is the slide field the diagram lives in ("diagram"); it keeps two diagrams on a page apart. */
export function diagramHTML(d: Diagram, path: string, frame: Size): string {
  const { nodes } = parseDiagram(d?.svg ?? "");
  const head = `dg-head-${hash(`${path}\n${d?.svg ?? ""}`)}`;
  const marker = `<defs><marker id="${head}" class="dg-marker" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="14" markerHeight="14" orient="auto-start-reverse"><path class="dg-head" d="M3.5 2L8 5L3.5 8"/></marker></defs>`;
  // Invalid SVG (validation has said why) draws the empty frame, so nothing around it moves.
  return `<div class="diagram"><svg viewBox="0 0 ${frame.w} ${frame.h}" width="${frame.w}" height="${frame.h}" role="img" aria-label="${esc(nameOf(nodes))}">${marker}${serializeDiagram(forPage(nodes, head, path))}</svg></div>`;
}
