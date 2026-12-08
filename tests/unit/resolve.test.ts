import { test } from "vitest";
import assert from "node:assert/strict";
import { resolveAuto } from "../../src/engine/agent/resolve";
import { fakeJev } from "./fakes";
import { must } from "./must";
import type { Chart, Series, Slide } from "../../src/engine/types";

const seriesOf = (s: Slide) => must(s.chart?.series, "chart.series");

const cats = ["2021", "2022", "2023", "2024", "2025"];
const chart = (series: Series[], extra: { chart?: Partial<Chart>; slide?: Partial<Slide> } = {}): Slide => ({ template: "chart", title: "Revenue [[doubled]] while margin rose", chart: { categories: cats, format: "£{v}m", series, ...extra.chart }, ...extra.slide });

test("no auto, no call", async () => {
  const jev = fakeJev();
  const r = await resolveAuto(chart([{ name: "Rev", mark: "bar", color: "focus", values: [1, 2, 3, 4, 5] }]), "consulting", jev);
  assert.equal(jev.calls.length, 0);
  assert.deepEqual(r.resolved, {});
});

test("marks, stacking, focus and icons in one call", async () => {
  const jev = fakeJev({ mark0: ["bar", 0.9], mark1: ["line", 0.8], stacking: ["side_by_side", 0.9], focus: ["item1", 0.8] });
  const s = chart([{ name: "Revenue", mark: "auto", values: [1, 2, 3, 4, 5] }, { name: "Margin", mark: "auto", format: "{v}%", values: [5, 6, 7, 8, 9] }],
    { chart: { stacking: "auto" }, slide: { focus: "auto" } });
  const r = await resolveAuto(s, "consulting", jev);
  assert.equal(jev.calls.length, 1);
  assert.deepEqual(seriesOf(r.slide).map((x) => x.mark), ["bar", "line"]);
  assert.equal(r.slide.chart?.stacking, "none");
  assert.deepEqual(seriesOf(r.slide).map((x) => x.color), ["neutral", "focus"]);
  assert.equal(r.slide.focus, undefined);
  assert.deepEqual(r.resolved["chart.series[1].mark"], { value: "line", p: 0.8 });
  assert.ok(jev.calls[0].questions.mark0.instructions.includes("Comparable series share one mark"));
});

test("a concrete value is never touched", async () => {
  const jev = fakeJev({ mark1: ["bar", 0.99] });
  const s = chart([{ name: "Revenue", mark: "line", color: "focus", values: [1, 2, 3, 4, 5] }, { name: "Cost", mark: "auto", color: "neutral", values: [1, 1, 1, 1, 1] }]);
  const r = await resolveAuto(s, "consulting", jev);
  assert.equal(seriesOf(r.slide)[0].mark, "line");
  assert.equal(Object.keys(jev.calls[0].questions).join(), "mark1");
});

test("below p 0.6 the default is used: bar for up to 6 categories, line for 7 or more", async () => {
  const jev = fakeJev({ mark0: ["line", 0.5] });
  const r = await resolveAuto(chart([{ name: "Rev", mark: "auto", color: "focus", values: [1, 2, 3, 4, 5] }]), "consulting", jev);
  assert.equal(seriesOf(r.slide)[0].mark, "bar");
});

test("comparable auto series end with one mark", async () => {
  const jev = fakeJev({ mark0: ["bar", 0.62], mark1: ["line", 0.91] });
  const s = chart([{ name: "Us", mark: "auto", color: "focus", values: [1, 2, 3, 4, 5] }, { name: "Them", mark: "auto", color: "neutral", values: [2, 2, 2, 2, 2] }]);
  const r = await resolveAuto(s, "consulting", jev);
  assert.deepEqual(seriesOf(r.slide).map((x) => x.mark), ["line", "line"]);
});

test("cards: focus sets tone, icons take Jev's pick", async () => {
  const jev = fakeJev({ focus: ["item2", 0.7], icon0: ["rocket", 0.3], icon1: ["wallet", 0.2], icon2: ["scale", 0.4] });
  const s: Slide = { template: "cards", title: "Three levers", focus: "auto", cards: ["Launch", "Pay", "Grow"].map((t) => ({ icon: "auto", title: t, text: "x" })) };
  const r = await resolveAuto(s, "consulting", jev);
  assert.deepEqual(must(r.slide.cards, "cards").map((c) => c.icon), ["rocket", "wallet", "scale"]);
  assert.deepEqual(must(r.slide.cards, "cards").map((c) => c.tone), ["neutral", "neutral", "focus"]);
});

test("table and steps focus", async () => {
  const jev = fakeJev({ focus: ["item0", 0.9] });
  const t = await resolveAuto({ template: "table", title: "t", focus: "auto", table: { columns: [{ label: "Plan" }, { label: "Price" }, { label: "Margin" }], rows: [{ cells: ["a", "1", "2"] }] } }, "consulting", jev);
  assert.deepEqual(must(t.slide.table?.columns, "table.columns").map((c) => !!c.focus), [false, true, false]);
  const st = await resolveAuto({ template: "steps", title: "t", focus: "auto", steps: [{ when: "1", title: "A", text: "a" }, { when: "2", title: "B", text: "b" }] }, "consulting", fakeJev({ focus: ["item1", 0.9] }));
  assert.deepEqual(must(st.slide.steps, "steps").map((x) => !!x.focus), [false, true]);
});

test("focus auto on a waterfall or a timeline flags one item", async () => {
  const wf: Slide = { template: "chart", title: "[[Price]] adds most", focus: "auto", chart: { kind: "waterfall", format: "£{v}m", items: [{ label: "FY24", value: 10 }, { label: "Price", value: 3 }, { label: "FY25", total: true }] } };
  const r = await resolveAuto(wf, "consulting", fakeJev({ focus: ["item1", 0.9] }));
  assert.deepEqual(must(r.slide.chart?.items, "chart.items").map((x) => !!x.focus), [false, true, false]);
  const tl: Slide = { template: "chart", title: "[[Pilot]] gates launch", focus: "auto", chart: { kind: "timeline", periods: ["Q1", "Q2", "Q3"], rows: [{ label: "Build", start: 0, end: 1 }, { label: "Pilot", start: 1, end: 2 }] } };
  const r2 = await resolveAuto(tl, "consulting", fakeJev({ focus: ["item1", 0.9] }));
  assert.deepEqual(must(r2.slide.chart?.rows, "chart.rows").map((x) => !!x.focus), [false, true]);
});

test("focus auto on a table picks a column or a row", async () => {
  const t: Slide = { template: "table", title: "[[Acme]] offers the highest limit", focus: "auto", table: { columns: [{ label: "Provider" }, { label: "Limit" }],
    rows: [{ cells: ["Bank", "£25k"] }, { cells: [{ value: "**Acme**", note: "launch" }, "£250k"] }] } };
  // Items: the columns after the first (here one), then the rows: item2 is the second row.
  const r = await resolveAuto(t, "consulting", fakeJev({ focus: ["item2", 0.9] }));
  assert.deepEqual(must(r.slide.table?.rows, "table.rows").map((x) => !!x.focus), [false, true]);
  assert.equal(!!r.slide.table?.columns[1].focus, false);
});

test("table focus names rows by their first cell, as plain text", async () => {
  const t: Slide = { template: "table", title: "T", focus: "auto", table: { columns: [{ label: "Provider" }, { label: "Limit" }], rows: [{ cells: [{ value: "**Acme**" }, "£250k"] }] } };
  const jev = fakeJev({ focus: ["item1", 0.9] });
  await resolveAuto(t, "consulting", jev);
  const options = JSON.stringify(jev.calls[0].questions.focus);
  assert.match(options, /Acme/);
  assert.doesNotMatch(options, /\*\*Acme/);
});

test("focus: a title highlight that is exactly one item's name picks it without asking", async () => {
  const jev = fakeJev({ focus: ["item3", 0.95] });
  const table = { template: "table", title: "EBITDA turns positive in [[FY25]]", focus: "auto",
    table: { columns: [{ label: "" }, { label: "FY23" }, { label: "FY24" }, { label: "FY25" }], rows: [{ cells: ["Revenue", "1", "2", "3"] }, { cells: ["EBITDA", "-1", "-0.5", "0.6"] }] } } as unknown as Slide;
  const r = await resolveAuto(table, "consulting", jev);
  const t = must(r.slide.table, "table");
  assert.equal(t.columns?.[3]?.focus, true);
  assert.ok(!t.rows?.some((x) => x.focus));
  assert.deepEqual(r.resolved.focus, { value: "item2", p: 1 });
  assert.equal(jev.calls.length, 0);
});

// One bar series: the focus is the bar the title is about (chart.highlight), or the whole series when the title is
// about all of it. A series that is the focus colours every bar, so nothing stands out.
const stages = ["Intro", "Pitched", "DD", "Term sheet"];
const oneSeries = (title: string, extra: Partial<Slide> = {}): Slide => ({ template: "chart", title, focus: "auto", ...extra,
  chart: { kind: "bars", categories: stages, format: "£{v}m", series: [{ name: "Cheque", mark: "bar", values: [0.75, 1.75, 2, 2] }] } });

test("one bar series: the bar the title highlights is the focus, with no model call", async () => {
  const jev = fakeJev();
  const r = await resolveAuto(oneSeries("The pipeline reaches £8.8m, led by [[DD]]"), "consulting", jev);
  assert.deepEqual(r.slide.chart?.highlight, { series: 0, index: 2 });
  assert.notEqual(seriesOf(r.slide)[0].color, "focus");
  assert.equal(r.slide.focus, undefined);
  assert.equal(jev.calls.length, 0);
});

test("one bar series: the model may pick a bar or the whole series; unsure, the whole series", async () => {
  const bar = await resolveAuto(oneSeries("Most of the pipeline is late-stage"), "consulting", fakeJev({ focus: ["item3", 0.9] }));
  assert.deepEqual(bar.slide.chart?.highlight, { series: 0, index: 3 });
  const all = await resolveAuto(oneSeries("The pipeline reaches £8.8m"), "consulting", fakeJev({ focus: ["all", 0.9] }));
  assert.equal(all.slide.chart?.highlight, undefined);
  assert.equal(seriesOf(all.slide)[0].color, "focus");
  const unsure = await resolveAuto(oneSeries("The pipeline reaches £8.8m"), "consulting", fakeJev({ focus: ["item0", 0.3] }));
  assert.equal(unsure.slide.chart?.highlight, undefined);
  assert.equal(seriesOf(unsure.slide)[0].color, "focus");
});

test("one series drawn as a line: the whole series is the focus (a highlight picks a bar)", async () => {
  const s = oneSeries("Cheques peak at [[DD]]");
  seriesOf(s)[0].mark = "auto";
  const r = await resolveAuto(s, "consulting", fakeJev({ mark0: ["line", 0.9] }));
  assert.equal(r.slide.chart?.highlight, undefined);
  assert.equal(seriesOf(r.slide)[0].color, "focus");
});

test("pitch: the highlight in the subtitle picks the focus", async () => {
  const jev = fakeJev();
  const t: Slide = { template: "table", title: "Pipeline", subtitle: "[[DD]] and term sheets hold £4m.", focus: "auto",
    table: { columns: [{ label: "Stage" }, { label: "Cheque" }], rows: stages.map((s) => ({ cells: [s, "£1m"] })) } };
  const r = await resolveAuto(t, "pitch", jev);
  assert.deepEqual(must(r.slide.table?.rows, "table.rows").map((x) => !!x.focus), [false, false, true, false]);
  assert.equal(must(r.slide.table?.columns, "table.columns").some((c) => c.focus), false);
  const c = await resolveAuto(oneSeries("Pipeline", { subtitle: "[[DD]] leads." }), "pitch", jev);
  assert.deepEqual(c.slide.chart?.highlight, { series: 0, index: 2 });
  assert.equal(jev.calls.length, 0);
});
