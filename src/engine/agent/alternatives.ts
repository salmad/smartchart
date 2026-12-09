/* Other ways to show a slide (spec 003, research R5): form alternatives on the runner-up templates and one depth
   alternative (fuller, or spare when the slide is already full). The router is near one-hot on a slide's own
   template, so the runner-ups come from asking it to choose among the templates not already there. The model writes each one through the template's
   card; code validates, measures and shortens it like any written slide, and drops what still fails. Labels come
   from code (src/engine/alternatives.ts); the model writes only `why`. */
import { canHaveAlts, NO_ALTS, type Candidate } from "../alternatives.js";
import { describe, isTemplate, OFFERED } from "../slides/schema.js";
import { hash } from "../versions.js";
import { applyPatch } from "./patch.js";
import { GUIDE, MENU_OPTIONS, STYLE_STATE, exampleFor, styleBlock } from "./prompts.js";
import { shorten, targets } from "./shorten.js";
import { checkWrite, type Measured } from "./write.js";
import type { AgentStepFn, ChatMessage, JevFn } from "./llm.js";
import type { Slide, Style, TemplateId } from "../types.js";

/** Among the templates not already there, one must be at least this likely to be worth a form alternative. */
export const P_FORM = 0.15;
/** At most this many form alternatives per request; one depth alternative joins them. */
export const MAX_FORMS = 2;

export interface OtherWaysArgs {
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
}
export interface OtherWays { candidates: Candidate[]; dropped: { axis: Candidate["axis"]; why: string }[]; modelCalls: number; probabilities?: Record<string, number> }

const SYSTEM = (style: Style) => `You write one other way to show a slide that already exists. ${styleBlock(style)}
Rules:
- Make the same point to the same reader. Change the form or the depth, never only the wording.
- Keep every figure, name and date on the original slide, exactly as written. Invent nothing: no figure, source, logo, person or company that is not on the original.
- Fill the template's fields as its card says. Leave out what does not fit rather than padding.
Call write_alternative once with the whole slide and one line on why this way shows the point well (under 100 characters, no filler).`;

const TOOL = { type: "function", function: { name: "write_alternative", description: "The other way to show the slide: the whole slide, and one line on why.",
  parameters: { type: "object", required: ["slide", "why"], properties: {
    slide: { type: "object", description: "The whole slide: { template, ...fields }.", additionalProperties: true },
    why: { type: "string", description: "One line, under 100 characters: what this way shows best." },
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

export async function otherWays({ slide, style, have, depths = [], titles = "", jev, agentStep, measure, shortenRounds = 2, repairs = 1 }: OtherWaysArgs): Promise<OtherWays> {
  if (!canHaveAlts(slide)) return { candidates: [], dropped: [{ axis: "form", why: `a ${slide.template} slide has no other ways` }], modelCalls: 0 };
  let modelCalls = 0;
  const choices = open([...have, slide]);
  let probabilities: Record<string, number> = {};
  if (choices.length) {
    const r = await jev(`Deck style: ${STYLE_STATE[style]}.\n${titles ? `Slides already in the deck:\n${titles}\n` : ""}The slide is a ${slide.template} slide now. Its content: ${JSON.stringify(slide)}`,
      { template: { instructions: `Which other template would show the same point best, for a reader who would take it in better in another form?\n${GUIDE}`, options: Object.fromEntries(choices.map((t) => [t, MENU_OPTIONS[t]])) } });
    probabilities = r.template.probabilities;
  }
  const forms = Object.entries(probabilities).sort((x, y) => y[1] - x[1]).filter(([t, p]) => isTemplate(t) && choices.includes(t) && p >= P_FORM).slice(0, MAX_FORMS).map(([t]) => t as TemplateId);
  const depth: Depth | undefined | null = depths.includes("fuller") ? (depths.includes("spare") ? null : "spare") : depths.includes("spare") ? "fuller" : undefined;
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
  const dropped: OtherWays["dropped"] = jobs.filter((j) => !j.done).map((j) => ({ axis: j.a.axis, why: j.failed ?? j.why }));
  return { candidates, dropped, modelCalls, probabilities };
}
