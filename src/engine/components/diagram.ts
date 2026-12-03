/* A diagram on the page: the agent's SVG, parsed and written back out (never inserted raw), in a frame drawn 1:1 at
   its slot's size. Classes are prefixed `dg-` on the way out so slide and doc styles (.title, .label, .legend) never
   reach in; components.css styles them from the theme. Arrowheads come from a marker the renderer owns, with an id
   unique to this diagram, set on each link by its classes. */
import type { Diagram } from "../types.js";
import type { Size } from "./diagram-frames.js";
import { hasClass, isEditableText, parseDiagram, serializeDiagram, textOf, walk, type SvgNode } from "./diagram-svg.js";
import { esc } from "./text.js";

/** A short, stable id from the diagram's place and contents (FNV-1a), so two diagrams on one page never share markers. */
const hash = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); };

/** The tree as the page draws it: prefixed classes, markers on the links, and each editable text's edit path
    (`${path}.text[i]`, counted in document order as diagramTexts counts them). */
function forPage(nodes: SvgNode[], head: string, path: string): SvgNode[] {
  let i = 0;
  const copy = (n: SvgNode): SvgNode => {
    const attrs: Record<string, string> = { ...n.attrs };
    if (isEditableText(n)) { attrs["data-path"] = `${path}.text[${i++}]`; attrs["data-kind"] = "esc"; }
    if (attrs.class) attrs.class = attrs.class.split(/\s+/).filter(Boolean).map((c) => `dg-${c}`).join(" ");
    if (hasClass(n, "link") && !hasClass(n, "plain")) {
      if (hasClass(n, "both")) attrs["marker-start"] = `url(#${head})`;
      attrs["marker-end"] = `url(#${head})`;
    }
    return { tag: n.tag, attrs, children: n.children.map((c) => (typeof c === "string" ? c : copy(c))) };
  };
  return nodes.map(copy);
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
  const marker = `<defs><marker id="${head}" class="dg-marker" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="14" markerHeight="14" orient="auto-start-reverse"><path class="dg-head" d="M2 1L8 5L2 9"/></marker></defs>`;
  // Invalid SVG (validation has said why) draws the empty frame, so nothing around it moves.
  return `<div class="diagram"><svg viewBox="0 0 ${frame.w} ${frame.h}" width="${frame.w}" height="${frame.h}" role="img" aria-label="${esc(nameOf(nodes))}">${marker}${serializeDiagram(forPage(nodes, head, path))}</svg></div>`;
}
