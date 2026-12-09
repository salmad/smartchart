/* Alternatives to a slide (spec 003, research R5): form alternatives on the runner-up templates and one depth
   alternative (fuller, or spare when the slide is already full). The router is near one-hot on a slide's own
   template, so the runner-ups come from asking it to choose among the templates not already there. The model writes each one through the template's
   card; code validates, measures and shortens it like any written slide, and drops what still fails. Labels come
   from code (src/engine/alternatives.ts); the model writes only `why`. */
import { canHaveAlts, factText, formOf, keepCheck, markdownOf, newFigures, NO_ALTS, type Candidate, type DocCandidate, type DocForm } from "../alternatives.js";
import { docCard } from "../docs/card.js";
import { parseText } from "../docs/ops.js";
import { giveIds } from "../docs/parse.js";
import { validateDoc } from "../docs/validate.js";
import { FIGURE_KINDS, type Block, type FigureBody } from "../docs/types.js";
import { describe, isTemplate, OFFERED } from "../slides/schema.js";
import { hash } from "../versions.js";
import { applyPatch } from "./patch.js";
import { GUIDE, MENU_OPTIONS, STYLE_STATE, exampleFor, styleBlock } from "./prompts.js";
import { shorten, targets } from "./shorten.js";
import { checkWrite, type Measured } from "./write.js";
import type { AgentStepFn, ChatMessage, JevFn } from "./llm.js";
import type { Slide, Style, TemplateId } from "../types.js";

/** Among the templates not already there, one must be at least this likely to be worth a form alternative. */
const P_FORM = 0.15;
/** At most this many form alternatives per request; one depth alternative joins them. */
const MAX_FORMS = 2;

export interface MakeAlternativesArgs {
  /** The slide as shown now. */
  slide: Slide
  style: Style
  /** Every alternative already there, the shown one included: none is repeated, and their templates are not offered again. */
  have: Slide[]
  /** Depth alternatives already there: each depth is made once per slide. */
  depths?: Depth[]
  /** The deck's slide titles, for the routing call. */
  titles?: string
  jev: JevFn; agentStep: AgentStepFn
  measure: (s: Slide) => Measured
  /** Rounds of automatic shortening before a candidate that is still too long goes back to its writer. */
  shortenRounds?: number
  /** Times a draft that fails its checks goes back to its writer with the issues before it is dropped. */
  repairs?: number
  /** The forms to write, already chosen (a close call's runner-up): no routing call and no depth alternative. */
  forms?: TemplateId[]
}
export interface MadeAlternatives { candidates: Candidate[]; dropped: { axis: Candidate["axis"]; why: string }[]; modelCalls: number; probabilities?: Record<string, number> }

const SYSTEM = (style: Style) => `You write one alternative to a slide that already exists: another way to show it. ${styleBlock(style)}
Rules:
- Make the same point to the same reader. Change the form or the depth, never only the wording.
- Keep every figure, name and date on the original slide, exactly as written. Invent nothing: no figure, source, link, logo, person or company that is not on the original. The one figure you may work out is a total of a table column, row or chart series, or a part's share of it, exact to the rounding you show (code recomputes it). No other: no averages, ratios, or ✗/✓ as numbers.
- Fill the template's fields as its card says. Leave out what does not fit rather than padding.
Call write_alternative once with the whole slide and one line on why this alternative shows the point well (under 100 characters, no filler).`;

const TOOL = { type: "function", function: { name: "write_alternative", description: "The alternative: the whole slide, and one line on why.",
  parameters: { type: "object", required: ["slide", "why"], properties: {
    slide: { type: "object", description: "The whole slide: { template, ...fields }.", additionalProperties: true },
    why: { type: "string", description: "One line, under 100 characters: what this alternative shows best." },
    depth: { type: "string", enum: ["fuller", "spare"], description: "Depth alternatives only: fuller (uses more of the template's options) or spare (less)." } } } } };

type Depth = "fuller" | "spare";
interface Ask { axis: Candidate["axis"]; template: TemplateId; depth?: Depth }

function prompt(a: Ask, slide: Slide, style: Style): string {
  const card = JSON.stringify(describe(a.template, style)), example = exampleFor(a.template, style);
  const what = a.axis === "form"
    ? `Write it as a ${a.template} slide: the same figures and message in that form.`
    : a.depth === "spare" ? `Write it as a ${a.template} slide again, spare: keep only what carries the point, and drop the options that do not (notes, annotations, a second series, a side diagram). Set depth to spare.`
    : a.depth === "fuller" ? `Write it as a ${a.template} slide again, fuller: use more of the template's options (marks, notes, annotations, logos, a side diagram) where they fit its content. Set depth to fuller.`
    : `Write it as a ${a.template} slide again, at another depth. If the slide uses few of the template's options (marks, notes, annotations, logos, a side diagram), write the fuller version using the ones that fit its content. If it already uses many, write the spare version that keeps only what carries the point. Say which in depth.`;
  return `The slide now:\n${JSON.stringify(slide)}\n\n${what}\n\nThe ${a.template} template's card:\n${card}${example === "(none)" ? "" : `\n\nAn example ${a.template} slide (for form only; take nothing from its content):\n${example}`}`;
}

/** The templates not already there that could show the slide: the routing question asked over them alone. */
const open = (have: Slide[]): TemplateId[] => {
  const taken = new Set(have.map((s) => s.template));
  return OFFERED.filter((t) => !NO_ALTS.includes(t) && !taken.has(t));
};

const toolArgs = (m: ChatMessage): { slide?: unknown; why?: unknown; depth?: unknown } | null => {
  const call = m.tool_calls?.find((c) => c.function.name === "write_alternative");
  if (!call) return null;
  try { return JSON.parse(call.function.arguments || "{}") as { slide?: unknown; why?: unknown; depth?: unknown }; } catch { return null; }
};

export async function makeAlternatives({ slide, style, have, depths = [], titles = "", jev, agentStep, measure, shortenRounds = 2, repairs = 1, forms: given }: MakeAlternativesArgs): Promise<MadeAlternatives> {
  if (!canHaveAlts(slide)) return { candidates: [], dropped: [{ axis: "form", why: `a ${slide.template} slide has no alternatives` }], modelCalls: 0 };
  let modelCalls = 0;
  const choices = open([...have, slide]);
  let probabilities: Record<string, number> = {};
  if (given) probabilities = Object.fromEntries(given.filter((t) => choices.includes(t)).map((t) => [t, 1]));
  else if (choices.length) {
    const r = await jev(`Deck style: ${STYLE_STATE[style]}.\n${titles ? `Slides already in the deck:\n${titles}\n` : ""}The slide is a ${slide.template} slide now. Its content: ${JSON.stringify(slide)}`,
      { template: { instructions: `Which other template would show the same point best, for a reader who would take it in better in another form?\n${GUIDE}`, options: Object.fromEntries(choices.map((t) => [t, MENU_OPTIONS[t]])) } });
    probabilities = r.template.probabilities;
  }
  const forms = Object.entries(probabilities).sort((x, y) => y[1] - x[1]).filter(([t, p]) => isTemplate(t) && choices.includes(t) && p >= P_FORM).slice(0, MAX_FORMS).map(([t]) => t as TemplateId);
  const depth: Depth | undefined | null = given ? null : depths.includes("fuller") ? (depths.includes("spare") ? null : "spare") : depths.includes("spare") ? "fuller" : undefined;
  const asks: Ask[] = [...forms.map((template): Ask => ({ axis: "form", template })), ...(depth === null ? [] : [{ axis: "depth" as const, template: slide.template, ...(depth ? { depth } : {}) }])];

  // The writers run side by side; validation runs one at a time (the measuring frame is shared). A draft that fails
  // its checks goes back to its writer with the issues, like any agent write, up to `repairs` times.
  type Job = { a: Ask; messages: ChatMessage[]; why: string; done?: Candidate; failed?: string };
  const jobs: Job[] = asks.map((a) => ({ a, messages: [{ role: "system", content: SYSTEM(style) }, { role: "user", content: prompt(a, slide, style) }], why: "" }));
  const seen = new Set([...have, slide].map((s) => hash(JSON.stringify(s))));
  for (let round = 0; round <= repairs; round++) {
    const due = jobs.filter((j) => !j.done && (round === 0 || j.failed));
    if (!due.length) break;
    const answers = await Promise.all(due.map((j) => agentStep({ messages: j.messages, tools: [TOOL] }).then((r) => r.message)));
    modelCalls += due.length;
    for (const [i, j] of due.entries()) {
      const message = answers[i], { a } = j, args = toolArgs(message);
      j.messages.push(message);
      const call = message.tool_calls?.[0];
      // Each round ends with the writer's own result, so a repair reads like any tool round trip.
      const back = (issues: string[]) => { j.failed = issues[0] ?? "it did not pass the slide's checks"; if (call) j.messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify({ applied: false, issues }) }); else j.messages.push({ role: "user", content: `Call write_alternative. ${issues.join(" ")}` }); };
      if (!args || !args.slide || typeof args.slide !== "object") { back(["the model did not write the slide"]); continue; }
      const draft = { template: a.template, ...(args.slide as Record<string, unknown>) };
      if (draft.template !== a.template) { back([`template: this is a ${a.template} slide; write it as one.`]); continue; }
      let w = await checkWrite(draft, { style, jev, brief: "", strict: true, measure });
      for (let r = 0; w.applied && w.issues.length && r < shortenRounds; r++) {
        const long = targets(w.issues, w.slide);
        if (!long.length) break;
        const cut = await shorten(long, style, agentStep, w.slide);
        modelCalls += long.length;
        if (!Object.keys(cut.set).length) break;
        w = await checkWrite(applyPatch(w.slide, cut.set).slide, { style, jev, brief: "", strict: true, measure });
      }
      if (!w.applied || w.issues.length) { back(w.issues); continue; }
      // FR-013: checked after shortening, which can change words. Figures may move, never appear.
      const extra = newFigures(slide, w.slide);
      if (extra.length) { back([`${extra.join("; ")}: not on the original slide. Show only figures the original shows, exactly as written; leave out what they cannot show.`]); continue; }
      const h = hash(JSON.stringify(w.slide));
      // A repeat is not repaired: the writer made a real slide, just one that is already there.
      if (seen.has(h)) { j.failed = undefined; j.why = "same as one already there"; continue; }
      seen.add(h);
      const why = typeof args.why === "string" && args.why.trim() ? args.why.trim() : a.axis === "form" ? `as a ${a.template} slide` : "at another depth";
      j.failed = undefined;
      j.done = { axis: a.axis, why, slide: w.slide, warnings: w.warnings, ...(a.axis === "depth" ? { depth: a.depth ?? (args.depth === "spare" ? "spare" : "fuller") } : {}) };
    }
  }
  const candidates = jobs.flatMap((j) => (j.done ? [j.done] : []));
  const dropped: MadeAlternatives["dropped"] = jobs.filter((j) => !j.done).map((j) => ({ axis: j.a.axis, why: j.failed ?? j.why }));
  return { candidates, dropped, modelCalls, probabilities };
}

/* Doc mode: alternatives to a run of doc blocks. Form moves between text and the figure kinds not there yet (the
   router asked over them alone, as for slides); depth is spare, once per group. The model writes each one; code
   checks it as the doc checks a block, and keepCheck says what it keeps of the original's words. An alternative that loses a
   figure, name or date goes back to its writer with what it lost, then is dropped (FR-013, FR-014). */

/** Kinds an alternative may become. Pictures, people and logos cannot come from words, so they are never offered. */
const DOC_FORMS: DocForm[] = ["prose", ...FIGURE_KINDS.filter((k) => !["image", "team", "logos"].includes(k))];
const FORM_OPTIONS: Record<DocForm, string> = Object.fromEntries(DOC_FORMS.map((f) => [f,
  f === "prose" ? "Text: paragraphs or a list, for a point read in order." : f === "callout" ? "A callout: a boxed note a reader must not miss." : MENU_OPTIONS[f as TemplateId]])) as Record<DocForm, string>;

export interface MakeDocAlternativesArgs {
  /** The blocks as shown now. */
  blocks: Block[]
  /** The forms already among the alternatives, the shown one included: none is offered again. */
  have: DocForm[]
  /** A spare alternative is already there. */
  spare?: boolean
  jev: JevFn; agentStep: AgentStepFn
  repairs?: number
}
export interface MadeDocAlternatives { candidates: DocCandidate[]; dropped: { axis: DocCandidate["axis"]; why: string }[]; modelCalls: number }

const DOC_SYSTEM = `You write one alternative to a passage of a doc that already exists: another way to show it.
Rules:
- Make the same point to the same reader. Change the form or the depth, never only the wording.
- Keep every figure, name and date in the passage, exactly as written. Invent nothing: no figure, source, person or company that is not in the passage.
- A figure has no title: its caption says what it shows. Fill its fields as its card says; leave out what does not fit rather than padding.
Call write_alternative once: markdown for text, or figure for a figure, and one line on why this alternative shows the point well (under 100 characters, no filler).`;

const DOC_TOOL = { type: "function", function: { name: "write_alternative", description: "The alternative: the passage shown another way, and one line on why.",
  parameters: { type: "object", required: ["why"], properties: {
    markdown: { type: "string", description: "Text: Markdown paragraphs, lists or a quote. No headings, no figures." },
    figure: { type: "object", description: "A figure: its body, the fields of its kind's card.", additionalProperties: true },
    why: { type: "string", description: "One line, under 100 characters: what this alternative shows best." } } } } };

interface DocAsk { axis: DocCandidate["axis"]; form: DocForm }

function docPrompt(a: DocAsk, original: string): string {
  const figure = a.form !== "prose" ? `\n\nThe ${a.form} figure's card:\n${JSON.stringify(docCard(a.form).card)}` : "";
  const what = a.axis === "depth"
    ? `Write it spare${a.form === "prose" ? ", as text" : `, as a ${a.form} figure again`}: cut the filler words and keep only what carries the point, but keep every figure, name and date.`
    : a.form === "prose" ? "Write it as text: the same facts as Markdown paragraphs or a list. Give markdown."
    : `Write it as a ${a.form} figure: the same facts in that form. Give figure, the ${a.form} body.`;
  return `The passage now, as the doc file writes it:\n${original}\n\n${what}${figure}`;
}

const docArgs = (m: ChatMessage): { markdown?: unknown; figure?: unknown; why?: unknown } | null => {
  const call = m.tool_calls?.find((c) => c.function.name === "write_alternative");
  if (!call) return null;
  try { return JSON.parse(call.function.arguments || "{}") as { markdown?: unknown; figure?: unknown; why?: unknown }; } catch { return null; }
};

/** The blocks a writer's answer is, or why it is not an alternative of that form. */
function docDraft(a: DocAsk, args: { markdown?: unknown; figure?: unknown }): { blocks: Block[]; warnings: string[] } | string {
  if (a.form === "prose") {
    if (typeof args.markdown !== "string") return "markdown: write the text.";
    const blocks = parseText(args.markdown);
    if (typeof blocks === "string") return blocks;
    if (blocks.some((b) => b.type === "heading" || b.type === "figure")) return "markdown: text only, with no heading and no figure.";
    return { blocks, warnings: [] };
  }
  if (!args.figure || typeof args.figure !== "object" || Array.isArray(args.figure)) return `figure: write the ${a.form} body.`;
  const blocks = giveIds([{ type: "figure", kind: a.form, id: "", body: args.figure as FigureBody }]);
  const v = validateDoc({ title: "x", blocks });
  return v.errors.length ? v.errors.join(" ") : { blocks, warnings: v.warnings };
}

export async function makeDocAlternatives({ blocks, have, spare = false, jev, agentStep, repairs = 1 }: MakeDocAlternativesArgs): Promise<MadeDocAlternatives> {
  let modelCalls = 0;
  const original = markdownOf(blocks), shownForm = formOf(blocks), facts = factText(blocks);
  const choices = DOC_FORMS.filter((f) => !have.includes(f) && f !== shownForm);
  let probabilities: Record<string, number> = {};
  if (choices.length) {
    const r = await jev(`A passage of a doc, as ${shownForm === "prose" ? "text" : `a ${shownForm} figure`} now:\n${original}`,
      { form: { instructions: "Which other form would show the same point best, for a reader who would take it in better another way?", options: Object.fromEntries(choices.map((f) => [f, FORM_OPTIONS[f]])) } });
    probabilities = r.form.probabilities;
  }
  const forms = Object.entries(probabilities).sort((x, y) => y[1] - x[1]).filter(([f, p]) => choices.includes(f as DocForm) && p >= P_FORM).slice(0, MAX_FORMS).map(([f]) => f as DocForm);
  const asks: DocAsk[] = [...forms.map((form): DocAsk => ({ axis: "form", form })), ...(spare ? [] : [{ axis: "depth" as const, form: shownForm }])];

  type Job = { a: DocAsk; messages: ChatMessage[]; done?: DocCandidate; failed?: string; why?: string };
  const jobs: Job[] = asks.map((a) => ({ a, messages: [{ role: "system", content: DOC_SYSTEM }, { role: "user", content: docPrompt(a, original) }] }));
  const seen = new Set([original]);
  for (let round = 0; round <= repairs; round++) {
    const due = jobs.filter((j) => !j.done && (round === 0 || j.failed));
    if (!due.length) break;
    const answers = await Promise.all(due.map((j) => agentStep({ messages: j.messages, tools: [DOC_TOOL] }).then((r) => r.message)));
    modelCalls += due.length;
    for (const [i, j] of due.entries()) {
      const message = answers[i], args = docArgs(message), call = message.tool_calls?.[0];
      j.messages.push(message);
      const back = (issue: string) => { j.failed = issue; if (call) j.messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify({ applied: false, issues: [issue] }) }); else j.messages.push({ role: "user", content: `Call write_alternative. ${issue}` }); };
      if (!args) { back("the model did not write the alternative"); continue; }
      const draft = docDraft(j.a, args);
      if (typeof draft === "string") { back(draft); continue; }
      const keeps = keepCheck(facts, factText(draft.blocks));
      if (keeps.keeps === "drops") { back(`it drops ${keeps.dropped.join(", ")}: keep every figure, name and date.`); continue; }
      const markdown = markdownOf(draft.blocks);
      // A repeat is not repaired: the writer made a real alternative, just one that is already there.
      if (seen.has(markdown)) { j.failed = undefined; j.why = "same as one already there"; continue; }
      seen.add(markdown);
      const why = typeof args.why === "string" && args.why.trim() ? args.why.trim() : j.a.axis === "depth" ? "spare" : `as ${j.a.form === "prose" ? "text" : `a ${j.a.form}`}`;
      j.failed = undefined;
      j.done = { axis: j.a.axis, form: j.a.form, why, markdown, keeps, warnings: draft.warnings, ...(j.a.axis === "depth" ? { depth: "spare" as const } : {}) };
    }
  }
  return { candidates: jobs.flatMap((j) => (j.done ? [j.done] : [])), dropped: jobs.filter((j) => !j.done).map((j) => ({ axis: j.a.axis, why: j.failed ?? j.why ?? "not written" })), modelCalls };
}
