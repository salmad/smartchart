import { test } from "vitest";
import assert from "node:assert/strict";
import { validate } from "../../src/engine/slides/schema";
import { linesIn, noteLines } from "../../src/engine/slides/table-space";
import type { Slide, Table } from "../../src/engine/types";

const lifecycle: Table = {
  columns: [{ label: "Stage" }, { label: "Most lenders", muted: true }, { bold: true, label: "FinBridge" }],
  rows: [
    { cells: [{ icon: "target", value: "Marketing" }, { note: "No model based targeting", value: "Bought lists" }, { note: "Targets fast-payback and activation", value: "Acquisition engine" }] },
    { cells: [{ icon: "scale", value: "Origination" }, { note: "Risk cut-offs, no price/limit elasticity", value: "Bureau scorecard" }, { note: "Profitability cut-offs, price & limit optimised together", value: "NPV decision engine" }] },
    { cells: [{ icon: "users", value: "Customer management" }, { note: "Rules-based", value: "Periodic reviews" }, { note: "NPV-based engine, every customer", value: "Next Best Action" }] },
    { cells: [{ icon: "database", value: "Data" }, { note: "Open Banking at best", value: "Bureaus, Companies House" }, { note: "Plus our card & test data", value: "AI-read web, director network" }] },
  ],
};
const slide = (extra: Partial<Slide> = {}): Slide => ({ template: "table", title: "What we do that other SME lenders don’t: [[AI makes the decision at every stage]]", table: lifecycle, ...extra });

test("words wrap at spaces and hyphens in the room given", () => {
  assert.equal(linesIn("Rules-based", 1000, 23), 1);
  assert.equal(linesIn("Profitability cut-offs, price & limit optimised together", 300, 23), 2);
  assert.equal(linesIn("", 300, 23), 0);
});

test("a note has no fixed character cap: one that fits its column passes", () => {
  const v = validate(slide({ caption: "SME card lifecycle" }), "consulting");
  assert.deepEqual(v.errors, []);
  assert.deepEqual(noteLines(lifecycle, false).map((r) => Math.max(...r)), [1, 1, 1, 1]);
});

test("notes that wrap cost their lines: the lifecycle table with a caption and takeaway overflows the budget", () => {
  const v = validate(slide({ caption: "SME card lifecycle", takeaway: "Same three stages as every lender. Different decisions, better data." }), "consulting");
  assert.ok(v.errors.some((e) => e.startsWith("table: this table costs")), v.errors.join("\n"));
});

test("a note that wraps warns with the one-line length for its column", () => {
  const long = { ...lifecycle, rows: lifecycle.rows.map((r, i) => (i ? r : { cells: [r.cells[0], r.cells[1], { value: "Acquisition engine", note: "Targets fast-payback customers first, then their activation and spend in the first three months after the card arrives" }] })) };
  const v = validate(slide({ table: long }), "consulting");
  assert.ok(v.warnings.some((w) => /^table\.rows\[0\]\.cells\[2\]\.note: wraps to 2 lines .* about \d+ characters stay on one line/.test(w)), v.warnings.join("\n"));
  assert.ok(!v.errors.some((e) => e.includes(".note")));
});

test("pitch hides cell notes: no note warnings", () => {
  const v = validate(slide({ subtitle: "AI decides at every stage." }), "pitch");
  assert.ok(!v.warnings.some((w) => w.includes(".note")));
});
