/* Spec 005: what the maker reads in the chat and the checks list is plain words. */
import { test } from "vitest";
import assert from "node:assert/strict";
import { ruleChecks } from "../../src/engine/agent/checks";
import { replyText } from "../../src/app/components/Chat";
import type { Slide } from "../../src/engine/types";

const CHART: Slide = { template: "chart", title: "Revenue grew from £2.1m to £9.4m in three years",
  chart: { categories: ["2022", "2025"], format: "£{v}m", series: [{ name: "Revenue", mark: "bar", color: "focus", values: [2.1, 9.4] }] } };
const AGENT_WORDS = /\[\[|\[-|\[\+|the user|never invent/i;

test("failing rule checks speak to the maker, with no markup or agent instructions", () => {
  for (const style of ["consulting", "pitch"] as const) {
    const failed = ruleChecks(style === "pitch" ? { ...CHART, title: "Revenue", subtitle: "Up from £2.1m to £9.4m" } : CHART, style, 1).filter((c) => !c.ok);
    assert.ok(failed.some((c) => c.id === "R4"), `${style}: R4 fails`);
    for (const c of failed) assert.doesNotMatch(c.msg, AGENT_WORDS, `${style} ${c.id}: ${c.msg}`);
  }
  assert.equal(ruleChecks(CHART, "consulting", 1).find((c) => c.id === "R8")?.msg, "Figures with no source or footnote: add where they come from");
});

test("a reply quoting slide markup shows the words only, line breaks kept", () => {
  assert.equal(replyText("Revenue grew [[4.5×]], churn [-rose-], margin [+up+].\n\nNext?"), "Revenue grew 4.5×, churn rose, margin up.\n\nNext?");
  assert.equal(replyText("Nothing to strip."), "Nothing to strip.");
});
