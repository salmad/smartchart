/* The agent's diagram SVG: parsed by a hand-written reader for a small subset of SVG, checked against a closed
   vocabulary, and written back out from the tree. Raw agent text never reaches the page: the renderer prints only
   what serializeDiagram writes. The vocabulary is the contract in specs/001-agent-drawn-diagrams/contracts/
   diagram-vocabulary.md; anything outside it is refused with a message naming it, never stripped. */

export type SvgTag = "g" | "rect" | "line" | "polyline" | "path" | "circle" | "text" | "tspan" | "title" | "desc";
export interface SvgNode { tag: SvgTag; attrs: Record<string, string>; children: (SvgNode | string)[] }

const TAGS: readonly SvgTag[] = ["g", "rect", "line", "polyline", "path", "circle", "text", "tspan", "title", "desc"];
const NUMERIC = ["x", "y", "width", "height", "rx", "x1", "y1", "x2", "y2", "cx", "cy", "r", "dx", "dy"];
const ATTRS = [...NUMERIC, "points", "d", "class", "text-anchor", "dominant-baseline", "transform"];
const ENUMS: Record<string, readonly string[]> = {
  "text-anchor": ["start", "middle", "end"],
  "dominant-baseline": ["auto", "alphabetic", "central", "middle", "hanging"],
};

/** The class vocabulary, and the elements each class goes on. */
const CLASS_ON: Record<string, readonly SvgTag[]> = {
  group: ["g"], box: ["g"], lane: ["g"], legend: ["g"], chip: ["g"],
  "tone-focus": ["g", "rect"], "tone-2": ["g", "rect"], "tone-3": ["g", "rect"], "tone-outline": ["g", "rect"],
  title: ["text"], line: ["text"], label: ["text"], op: ["text"], caps: ["text"],
  link: ["line", "polyline", "path"], both: ["line", "polyline", "path"], plain: ["line", "polyline", "path"], dashed: ["line", "polyline", "path"], step: ["line", "polyline", "path"],
};
export const DIAGRAM_CLASSES: readonly string[] = Object.keys(CLASS_ON);
/** Words that are refused outright, so the guide can name them. */
export const DIAGRAM_REFUSED: readonly string[] = ["style", "fill", "stroke", "font-*", "filter", "href", "id", "on*", "foreignObject", "image", "script"];
/** Texts a person may edit in place: their index in this order is the edit path `diagram.text[i]`. */
const EDITABLE = ["title", "line", "label"];

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ESC[c]);
const NUM = /^\s*-?(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?\s*$/i;
const isTag = (t: string): t is SvgTag => (TAGS as readonly string[]).includes(t);
const classes = (n: SvgNode) => (n.attrs.class ?? "").split(/\s+/).filter(Boolean);
export const hasClass = (n: SvgNode, c: string) => classes(n).includes(c);

/** Path data: absolute M L H V Z, with numbers. Returns an error, or null. */
function checkPath(d: string): string | null {
  const bad = d.match(/[a-df-zA-DF-Z]/g)?.find((c) => !"MLHVZ".includes(c));
  if (bad) return `path commands must be M, L, H, V or Z (found ${bad})`;
  if (!/^\s*M/.test(d)) return "a path starts with M";
  const nums = d.split(/[MLHVZ]/).join(" ").split(/[\s,]+/).filter(Boolean);
  if (nums.some((x) => !NUM.test(x))) return `path data must be numbers between the commands (got "${d.slice(0, 40)}")`;
  return null;
}

/** One attribute's value, or the reason it is refused. */
function checkAttr(tag: string, name: string, value: string): string | null {
  if (!ATTRS.includes(name)) return `attribute "${name}" is not allowed on <${tag}>`;
  if (NUMERIC.includes(name) && !NUM.test(value)) return `attribute "${name}" on <${tag}> must be a number (got "${value.slice(0, 20)}")`;
  if (ENUMS[name] && !ENUMS[name].includes(value.trim())) return `attribute "${name}" must be one of ${ENUMS[name].join(", ")} (got "${value.slice(0, 20)}")`;
  if (name === "transform" && !/^\s*translate\(\s*-?[\d.]+(\s*[,\s]\s*-?[\d.]+)?\s*\)\s*$/.test(value)) return `transform must be translate(…) (found ${value.trim().slice(0, 24)})`;
  if (name === "points") { const p = value.split(/[\s,]+/).filter(Boolean); if (p.length < 4 || p.length % 2 || p.some((x) => !NUM.test(x))) return `points on <${tag}> must be pairs of numbers`; }
  if (name === "d") return tag === "path" ? checkPath(value) : `attribute "d" is not allowed on <${tag}>`;
  if (name === "class") {
    for (const c of value.split(/\s+/).filter(Boolean)) {
      if (!CLASS_ON[c]) return `class "${c}" is not in the vocabulary (${DIAGRAM_CLASSES.join(", ")})`;
      if (!(CLASS_ON[c] as readonly string[]).includes(tag)) return `class "${c}" goes on <${CLASS_ON[c].join("> or <")}>, not <${tag}>`;
    }
  }
  return null;
}

/** Read the SVG contents into a tree. `nodes` is empty whenever there is an error. Never throws. */
export function parseDiagram(svg: string): { nodes: SvgNode[]; errors: string[] } {
  const errors: string[] = [], fail = (m: string) => { if (!errors.includes(`diagram.svg: ${m}`)) errors.push(`diagram.svg: ${m}`); };
  if (typeof svg !== "string" || !svg.trim()) return { nodes: [], errors: ["diagram.svg: empty"] };
  const root: SvgNode[] = [], stack: SvgNode[] = [];
  const add = (x: SvgNode | string) => (stack.length ? stack[stack.length - 1].children : root).push(x);
  const decode = (s: string, at: number) => s.replace(/&([^;\s&<]*);?/g, (all, name: string) => {
    if (all.endsWith(";") && ENTITY[name]) return ENTITY[name];
    fail(`malformed at character ${at}: "${all.slice(0, 12)}" is not one of &amp; &lt; &gt; &quot; &apos;`);
    return all;
  });
  let i = 0;
  // Syntax that leaves the position unclear stops the read; a refused name or a stray close is reported and the read goes on.
  read: while (i < svg.length) {
    const lt = svg.indexOf("<", i);
    if (lt !== i) {
      const text = svg.slice(i, lt < 0 ? svg.length : lt);
      if (text.trim() && !stack.length) { fail(`malformed at character ${i}: text outside an element ("${text.trim().slice(0, 20)}")`); }
      add(decode(text, i));
      if (lt < 0) break;
      i = lt;
    }
    const at = i;
    if (svg.startsWith("</", i)) {
      const m = /^<\/([A-Za-z][\w:-]*)\s*>/.exec(svg.slice(i));
      if (!m) { fail(`malformed at character ${at}: a closing tag that does not end`); break; }
      const open = stack.map((n) => n.tag as string).lastIndexOf(m[1]);
      if (open < 0) fail(`malformed at character ${at}: </${m[1]}> closes nothing open`);
      else { if (open !== stack.length - 1) fail(`malformed at character ${at}: </${m[1]}> closes <${m[1]}> before <${stack[stack.length - 1].tag}>`); stack.length = open; }
      i += m[0].length;
      continue;
    }
    const name = /^<([A-Za-z][\w:-]*)/.exec(svg.slice(i));
    if (!name) { fail(`malformed at character ${at}: "<" that starts no element${svg[i + 1] === "!" ? " (comments, CDATA and declarations are not allowed)" : ""}`); break; }
    const tag = name[1];
    if (!isTag(tag)) fail(`<${tag}> is not allowed (allowed: ${TAGS.join(", ")})`);
    const node: SvgNode = { tag: isTag(tag) ? tag : "g", attrs: {}, children: [] };
    i += name[0].length;
    for (;;) {
      const ws = /^\s*/.exec(svg.slice(i))?.[0].length ?? 0;
      i += ws;
      if (svg.startsWith("/>", i)) { i += 2; add(node); continue read; }
      if (svg[i] === ">") { i += 1; add(node); stack.push(node); continue read; }
      const a = /^([A-Za-z_:][\w:.-]*)\s*=\s*(["'])/.exec(svg.slice(i));
      if (!ws || !a) { fail(`malformed at character ${i}: expected an attribute written name="value", or the end of <${tag}>`); break read; }
      const end = svg.indexOf(a[2], i + a[0].length);
      if (end < 0) { fail(`malformed at character ${i}: the value of "${a[1]}" is not closed`); break read; }
      const raw = svg.slice(i + a[0].length, end);
      if (raw.includes("<")) { fail(`malformed at character ${i}: "<" inside the value of "${a[1]}"`); break read; }
      const value = decode(raw, i), why = checkAttr(tag, a[1], value);
      if (why) fail(why);
      if (a[1] in node.attrs) fail(`malformed at character ${i}: "${a[1]}" given twice`);
      node.attrs[a[1]] = value;
      i = end + 1;
    }
  }
  if (stack.length && !errors.some((e) => e.includes("malformed"))) fail(`malformed at character ${svg.length}: <${stack[stack.length - 1].tag}> is not closed`);
  return errors.length ? { nodes: [], errors } : { nodes: root, errors };
}

/** Write the tree back out: attributes in their order, text escaped, childless elements self-closed. */
export function serializeDiagram(nodes: (SvgNode | string)[]): string {
  return nodes.map((n) => {
    if (typeof n === "string") return escape(n);
    const attrs = Object.entries(n.attrs).map(([k, v]) => ` ${k}="${escape(v)}"`).join("");
    return n.children.length ? `<${n.tag}${attrs}>${serializeDiagram(n.children)}</${n.tag}>` : `<${n.tag}${attrs}/>`;
  }).join("");
}

/** Every element in document order. */
export function walk(nodes: (SvgNode | string)[], visit: (n: SvgNode, parents: SvgNode[]) => void, parents: SvgNode[] = []): void {
  for (const n of nodes) if (typeof n !== "string") { visit(n, parents); walk(n.children, visit, [...parents, n]); }
}

/** A text's words, its tspans included. */
export const textOf = (n: SvgNode): string => n.children.map((c) => (typeof c === "string" ? c : textOf(c))).join("");

/** A text a person may edit in place (class title, line or label; an operator is drawn, not written). */
export const isEditableText = (n: SvgNode) => n.tag === "text" && EDITABLE.some((c) => hasClass(n, c));

/** The editable texts in document order: `diagram.text[i]` is the i-th. */
export function diagramTexts(nodes: SvgNode[]): SvgNode[] {
  const out: SvgNode[] = [];
  walk(nodes, (n) => { if (isEditableText(n)) out.push(n); });
  return out;
}

/** A diagram field's value (`{ svg }`): what `….text[i]` paths reach into, wherever the diagram sits. */
export const isDiagram = (v: unknown): v is { svg: string } => v !== null && typeof v === "object" && !Array.isArray(v) && typeof (v as { svg?: unknown }).svg === "string";

/** The i-th editable text's words, or undefined when there is none. */
export function diagramText(svg: string, index: number): string | undefined {
  const t = diagramTexts(parseDiagram(svg).nodes)[index];
  return t ? textOf(t) : undefined;
}

/** The SVG with the i-th editable text's words replaced and nothing else touched; null when there is no such text
    (or the SVG does not parse). The words replace the text's children: no starter's editable text has tspans, and a
    text that did would become one line. */
export function setDiagramText(svg: string, index: number, text: string): string | null {
  const { nodes, errors } = parseDiagram(svg), t = diagramTexts(nodes)[index];
  if (errors.length || !t) return null;
  t.children = [text];
  return serializeDiagram(nodes);
}
