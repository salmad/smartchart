# Quickstart: validating Alternatives

**Prerequisites:**
- `npm install`, with `.env` holding the model keys (`OPENROUTER_API_KEY`, Jev).
- `npm run dev`, with an editor account signed in.

**Automated checks:** `npm run build`, `npm run lint`, `npm test` and `npm run test:browser` all pass.

## 1. Slides on demand (US1, SC-001, SC-003, SC-004)

1. Open a deck with a chart slide, select it and press **Alternatives**.
   - **Expect:** within 30 seconds, a grey "1/N" chip and a stacked tile in the strip, a dot rail beside the slide, and
     the pill under the stage. The deck still reads 01…06.
2. Press ↓ and ↑.
   - **Expect:** the alternatives swap in place, and ← → still move between slides.
3. Dismiss one, then Keep another.
   - **Expect:** the marker is gone and the Versions panel shows one "Kept: <label>" version.
4. Undo (restore the version before).
   - **Expect:** the alternatives come back.

## 2. The room sees one slide (US3, SC-005)

With slide 2 showing alternative 3:
- **Present (F), the presenter view (P) and the PDF download:** each shows alternative 3 with no marker.
- **Share link:** open it in a private window. It shows alternative 3. The response JSON holds no `alts`.
- **Viewer role:** the account sees alternative 3 with no chip.

## 3. Docs (US2)

1. On a paragraph with five figures, use **Alternatives** from the block handle.
   - **Expect:** a chip in the margin, ↑ ↓ swap in place, and the page below doesn't move.
2. Keep the table.
3. Check **Download → Markdown** and the share link.
   - **Expect:** both show only the table, with no `occam:alternatives` fence.

## 4. Agents over MCP (US5, SC-007)

1. With the deck open in the editor, have Claude Code call
   `add_alternatives { deckId, slideId, alternatives: [2 slides] }`.
   - **Expect:** within about 12 seconds the slide gains "1/3" live, and the selected one is unchanged.
2. Send an invalid candidate.
   - **Expect:** it is returned under `dropped` with the check's reason.
3. Run `npm run eval:mcp -- --only=alternatives`.
   - **Expect:** "another version of slide X" leads to `add_alternatives` in 100% of runs.

## 5. Close calls (US4, SC-006)

- Run `node docs/temp/close-calls.mjs` over the harness requests.
  - **Expect:** a fire rate between 10% and 15%, and 0% where the request names a template.
- In the chat, make a market-share slide.
  - **Expect:** the reply arrives first, then the slide gains "1/2".

## 6. Proposals carried over (SC-010)

- Run the carry-over script on a copy of the database.
  - **Expect:** each stored proposal is an `alternatives` block, with the original shown.
- In the editor, step to the proposal and Keep it.
  - **Expect:** the same result as approving it did before.

## 7. Full-size review (Principle VII)

Render each alternative type (big number, table, fuller chart, spare) at full size in consulting and pitch, Ink and
Paper (`/src/dev/review.html?only=<i>&full=1`). Look for gaps, overflow and collisions, and log the findings in
`docs/temp/apple-bar-review.md`.

## 8. Richer default (US6, SC-009)

- With `npm run dev` up: `npm run eval:mcp -- --occam --no-judge --n=2 --only=<the 23 non-routing cases> --label=<label>`
  (Claude Code on Sonnet, the subscription), before and after the change.
- `node docs/temp/capability-use.mjs --label=<label> --out=before|after` writes the fit table and the per-template
  rates against the gallery.
- **Expect:** each option used in ≥ 50% of the runs whose content calls for it, with failed checks not rising. On a
  clean write of a table scored in marks on 6 criteria or fewer with no icons, `suggestions` names S6; `check_slide` on a
  consulting table asks J3 about its criteria.
