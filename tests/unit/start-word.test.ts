/* Spec 004, US2: the empty deck's button says what will be made. */
import { test } from "vitest";
import assert from "node:assert/strict";
import { startWord } from "../../src/app/components/Composer";

test("short text makes a slide; a file or long material makes a deck", () => {
  assert.equal(startWord("Revenue grew 4.5x", 0), "Make a slide");
  assert.equal(startWord("x".repeat(600), 0), "Make a slide");
  assert.equal(startWord("x".repeat(601), 0), "Make a deck");
  assert.equal(startWord("", 1), "Make a deck");
});
