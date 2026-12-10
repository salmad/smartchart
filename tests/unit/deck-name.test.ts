/* Spec 004: the in-app agent names an unnamed deck alongside its first write; code only stores the name. */
import { test } from "vitest";
import assert from "node:assert/strict";
import { NAME_MAX, runTurn, type AgentDeck, type MeasureFn } from "../../src/engine/agent/agent";
import { stateBlock, type ToolDef } from "../../src/engine/agent/agent-prompt";
import type { ChatMessage } from "../../src/engine/agent/llm";
import type { Slide } from "../../src/engine/types";
import { fakeAgent, fakeJev, say, toolCall } from "./fakes";

const CHART: Slide = { template: "chart", title: "Revenue grew [[4.5×]] from £2.1m to £9.4m", source: "Company accounts",
  chart: { categories: ["2022", "2023", "2024", "2025"], format: "£{v}m", series: [{ name: "Revenue", mark: "bar", color: "focus", values: [2.1, 4.8, 7.2, 9.4] }] } };
const setup = (name: string | null = null) => {
  const deck: AgentDeck = { style: "consulting", theme: "ink", name, slides: [] };
  const measure: MeasureFn = Object.assign((): string[] => [], { lines: 1 });
  return { deck, history: [] as ChatMessage[], working: new Set<string>(), measure, log: () => {} };
};
const text = (m: ChatMessage | undefined) => m?.content ?? "";
const reservedId = (messages: ChatMessage[]) => JSON.parse(text(messages.filter((m) => m.role === "tool").at(-1))).slideId;
/** One assistant step that writes the reserved slide and names the deck together. */
const writeAndName = (name: unknown) => (m: ChatMessage[]): ChatMessage => {
  const write = toolCall("edit_slide", { slideId: reservedId(m), slide: CHART, reply: "Revenue grew 4.5×." });
  const naming = toolCall("name_deck", { name });
  return { ...write, tool_calls: [...(write.tool_calls ?? []), ...(naming.tool_calls ?? [])] };
};
const NEW = { intent: ["new_slide", 0.95] as [string, number], template: ["chart", 0.9] as [string, number] };

test("the deck state tells the agent whether the deck has a name", () => {
  const base = { style: "consulting" as const, theme: "ink" as const, slides: [], selection: null };
  assert.match(stateBlock(base), /^Deck state\nName: \(none\)\n/);
  assert.match(stateBlock({ ...base, name: "Acme Series A" }), /\nName: Acme Series A\n/);
});

test("naming alongside the first write stores the name and costs no extra model call", async () => {
  const ctx = setup(), seen: (AgentDeck["name"])[] = [];
  const r = await runTurn({ ...ctx, text: "Revenue £2.1m, 4.8, 7.2, 9.4 for 2022–25", selection: null, onChange: (d) => seen.push(d.name),
    models: { agentStep: fakeAgent([writeAndName("  Acme   revenue  ")]), jev: fakeJev(NEW) } });
  assert.equal(ctx.deck.name, "Acme revenue");
  assert.equal(seen.at(-1), "Acme revenue");
  assert.equal(r.modelCalls, 1);
  assert.equal(r.reply, "Revenue grew 4.5×.");
});

test("an empty name is refused and the deck stays unnamed", async () => {
  const ctx = setup();
  await runTurn({ ...ctx, text: "Revenue chart", selection: null,
    models: { agentStep: fakeAgent([writeAndName("   "), say("Done.")]), jev: fakeJev(NEW) } });
  assert.equal(ctx.deck.name, null);
  assert.ok(ctx.history.some((m) => m.role === "tool" && text(m).includes("2 to 5 words")));
});

test("a long name is cut", async () => {
  const ctx = setup();
  await runTurn({ ...ctx, text: "Revenue chart", selection: null,
    models: { agentStep: fakeAgent([writeAndName("x".repeat(200))]), jev: fakeJev(NEW) } });
  assert.equal(ctx.deck.name?.length, NAME_MAX);
});

test("the tool is offered and the prompt keeps a maker's name", async () => {
  const ctx = setup("Board pack");
  const agentStep = fakeAgent([(m, tools) => {
    assert.ok(((tools ?? []) as ToolDef[]).some((t) => t.function.name === "name_deck"));
    assert.ok(text(m[0]).includes("rename it only when the user asks"));
    assert.ok(m.some((x) => text(x).includes("Name: Board pack")));
    return say("Hello.");
  }]);
  await runTurn({ ...ctx, text: "hi", selection: null, models: { agentStep, jev: fakeJev({ intent: ["other", 0.9] }) } });
  assert.equal(ctx.deck.name, "Board pack");
});

test("create_slide reminds the agent to name an unnamed deck, and only then", async () => {
  for (const name of [null, "Board pack"]) {
    const ctx = setup(name);
    let created: { unnamed?: string } = {};
    const step = (m: ChatMessage[]) => { created = JSON.parse(text(m.filter((x) => x.role === "tool").at(-1))); return writeAndName("Acme revenue")(m); };
    await runTurn({ ...ctx, text: "Revenue chart", selection: null, models: { agentStep: fakeAgent([step]), jev: fakeJev(NEW) } });
    assert.equal(!!created.unnamed, name === null);
  }
});
