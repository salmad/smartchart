# Connector feedback: issues, formatting, tables, import — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline; the user does not want a subagent reviewer). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Occam as easy for an agent to fill as Google Docs (one call, tables that survive, standard bold and italics) and let an agent read, describe and comment on roadmap issues, with no waste per write.

**Architecture:** Everything rides the existing doc format and tool layer. Formatting is the shared inline markup (`slides/markup.ts`, `components/text.ts`) plus the doc parser (`docs/parse.ts`); the agent learns it from one short line repeated on every tool that takes text. Issue descriptions are doc files already, so the new issue tools reuse the doc parser and the existing `putIssueBody` / `addIssueComment` storage. Doc tables stay the shared table component; only the doc's limits, the agent's card and the figure frame change.

**Tech Stack:** TypeScript (strict), Tiptap/ProseMirror editor, Neon Postgres, vitest, Playwright.

**Spec:** The feedback analysis and the user's decisions in this session (2026-11-27), summarised here:
1. Accept issue keys ("SME-11") wherever an issue id is taken.
2. Italics, written the way models already write them (`*italic*`).
3. Markdown pipe tables become table figures.
4. Doc tables have no fixed row/column cap and scroll inside a fixed space.
5. Write results return only what changed, with no waste per write.
6. `create_doc` takes a whole Markdown document in one call, checked like any other write.
7. Agents can write an issue's description and comment on it. No docs nested under issues: link from the description instead.
8. Links: select words and paste a URL → the words become a link. Paste a bare URL → it shows as a pill.
9. The formatting rules are stated to the agent in one concise line, aligned to Markdown.

**Decided:** Markdown in, one shape stored: whatever an agent or a paste gives (a pipe table, later perhaps other Markdown), Occam keeps it as its own block, so every table is a figure with an id, edited by path and judged by the same checks. The agent is told once, in `FORMAT` (Task 9).

**Decided:** italics everywhere: slides, docs and issue descriptions share one markup, so `*x*` means the same thing in all of them. Leaner writes never cost quality: every write still reports every problem in the whole doc.

## Status (resume here)

| Task | State | Commit |
|---|---|---|
| Fix: get_issue "upstream" error (SQL parameters `$2/$3` → `$1/$2` in `api/_lib/db-roadmaps.ts`) | Done, pushed, live | `1ddebd1` |
| 1. Issue keys | Done. Keys are resolved once in `api/_lib/roadmap-service.ts` `run()` via `withIssueIds` (`roadmap-view.ts`), not per tool; the new issue tools in Task 7 get it for free. | `b1ab714` |
| 2. Italics everywhere | Done; see the notes under Task 2 | `9e3b507` |
| 3. Pipe tables | Done; see the notes under Task 3 | `daca32d` |
| 4. Tables scroll, no cap | Done; see the notes under Task 4 | `bc084a3` |
| 5. Lean write results | Done; see the notes under Task 5 | `9a60dc1` |
| Fix: the doc table card offered slide-only fields (`table.key`, target, heat, flow); now left out, refused as unknown fields | Done | `131c736` |
| 6. create_doc takes Markdown | Done. Refused lines now count from the Markdown given (they were off by 4, in create_block too). | `4500457` |
| 7. Issue description and comments | Done. `write_issue_body` / `add_issue_comment` in `src/engine/tools/roadmap-issue-text.ts`; `parseBody` in `docs/parse.ts` is the one parse of head-less Markdown. | `0afb600` |
| 8. Link paste and pills | Done. Pills in `components/text.ts` (`prose`, `renderPill`), the editor atom in `editor/pill.ts` (also owns paste-over-words), names from `src/app/pageNames.ts`. Deferred: End after a link made in the editor can jump out of the paragraph (ledger). | `7065f8c` |
| 9. One formatting line | Done. `FORMAT` in `guide-text.ts` ends the four Markdown tools; `add_issue_comment` keeps "Plain text" (comments draw as plain text). | `7f388ae` |
| Final review fixes | Done. Bold/italic and bracketed addresses, a URL inside a link's words, `create_issues` parent by key; three editor browser tests wait a frame after End/Home. | `6f673e3` |
| 10. Ship | Pushed to `main` and live (Vercel Ready). Production replay not run here: this session's connector tool list was cached from before the push; proposed as its own session. | |

- **Already failing before this work:** `tests/browser/roadmap-gantt.spec.ts` "drops a dateless issue onto the timeline" and "clicks a dateless lane to set dates". They fail on a clean tree too, so ignore them when judging these tasks. In a full run, one or two `doc-edit.spec.ts` cursor-timing tests (and once `doc-done.spec.ts`) can fail under load and pass alone; which ones changes run to run.
- **Pre-existing lint errors:** only in the untracked `.agents/` folder and `scripts/generate-og.mjs`. Use `npx eslint src api tests` to lint this work.
- **Working style:** execute inline, task by task, and stop at each task boundary for the user's go-ahead. Review every visual change at full size and log critiques in `docs/temp/apple-bar-review.md`.
- **Checks per task:** `npx vitest run`, `npm run build`, `npx eslint src api tests`, `npm run test:browser`. Use the dev preview `dev` (port 5173): `/src/dev/docs.html` for docs, `/src/dev/review.html?only=<i>&full=1` for slides.

## Global Constraints

- No `any`, no inline styles (CLAUDE.md). Pill and frame styling go in `doc.css`; table internals stay in `components.css`.
- Slides use `slides.css` and `components.css` unchanged; `doc.css` never reaches inside a figure's canvas (CLAUDE.md).
- Thin harness: checks warn, they never silently rewrite (CLAUDE.md). The parser never rewrites what a person or agent wrote: `_x_` stays as written, and a check suggests `*x*`.
- Product name in every agent-facing string: Occam.
- MCP server instructions stay well under 2,000 characters (`src/engine/tools/instructions.ts:3`).
- Every new write tool takes `request` (the user's own words), like the other writes.
- Pills render only in doc prose (paragraphs, lists, quotes, headings) and issue bodies; slides and figure fields keep drawing a bare URL as text.
- Nothing is pushed, and nothing is created in the user's real workspace, without the user's yes at that point.

## Review Focus

1. **`* item` at the start of a line** is a Markdown bullet, not italics: models write it. Expected: a bullet list, the same as `- item`. Test in Task 2.
2. **Arithmetic and stray asterisks** (`2 * 3 * 4`, `5*`) stay literal, and `***x***` is bold italic with no stray `*`. Test in Task 2.
3. **Ragged and escaped pipe tables**: a row with fewer cells, `\|` inside a cell, an alignment row with colons. Expected: short rows padded with empty cells, `\|` kept as a literal pipe, alignment read into `align`. Test in Task 3.
4. **A URL ending a sentence** (`see https://x.com/a.` or `(https://x.com/a)`). Expected: the trailing `.` or `)` is not part of the link. Test in Task 8.
5. **An agent writes a description while a person is editing it.** Expected: `conflict`, nothing overwritten, and the fix says to re-read with `get_issue`. Test in Task 7.

---

### Task 1: Accept issue keys wherever an issue id is taken

**Files:**
- Modify: `src/engine/tools/roadmap-view.ts` (the resolver, next to the other issue helpers)
- Modify: `src/engine/tools/roadmaps.ts:145-149` (`get_issue`), `src/engine/tools/roadmap-writes.ts:214-220` (`update_issue`), `src/engine/tools/roadmap-tree-writes.ts` (`move_issue` `issueId` and `parentId`, `delete_issue`)
- Modify: the `ISSUE_ID` description in `src/engine/tools/roadmaps.ts:17`
- Test: `tests/unit/roadmap-tools.test.ts`

**Interfaces:**
- Produces: `resolveIssueId(roadmap: Roadmap, issues: readonly Issue[], idOrKey: string): string | null`. It returns the issue's id for an id, or for a key `<prefix>-<number>` (prefix case-insensitive), and `null` otherwise. Soft-deleted issues resolve too: `get_issue` opens them.

- [x] **Step 1: Write the failing tests.** `get_issue` with `issueId: 'SME-2'` returns the same `id` as with the real id. `'sme-2'` works too. `'XYZ-2'` and `'SME-999'` give `not_found` "No such issue.". `update_issue` and `move_issue` with keys change those issues.
- [x] **Step 2: Run them and see them fail.** Run `npx vitest run tests/unit/roadmap-tools.test.ts`. Expected: the key cases FAIL.
- [x] **Step 3: Implement `resolveIssueId` and call it first in each tool listed.** `ISSUE_ID.description` becomes `'An issue id or its key (SME-11), from get_roadmap or list_issues.'`.
- [x] **Step 4: Run them and see them pass.** Same command. Expected: PASS.
- [x] **Step 5: Commit.** Message: `Roadmaps: issue tools take a key (SME-11) as well as an id`.

### Task 2: Italics in the shared markup, the read view and the editor

**Files:**
- Modify: `src/engine/slides/markup.ts`: mark `"i"` (tokens `*`…`*`), in `ORDER` after `"b"`. `PAIRS` matches `***x***` first (bold and italic), then `**x**`, then `*x*`, so the bold pattern never takes the first `*` of an italic.
- Modify: `src/engine/components/text.ts:10-13` (`md`): the same three passes in the same order, so `***x***` → `<strong><em>x</em></strong>`
- Modify: `src/engine/docs/parse.ts`: `* item` and `+ item` lines start a bullet list like `- item` (`ITEM`, `LIST_LINE`, `starts()`). Nothing else is rewritten.
- Modify: `src/engine/docs/readability.ts`: a suggestion (never an edit) when a text block holds `_words_` flanked by spaces or punctuation: `Underscores are not italics here; write *words*.` It doesn't fire on snake_case or `__init__`.
- Modify: `src/engine/docs/prose.ts:118` `TOKENS`: the italic token, so typed `*x*` is recognised
- Modify: `src/app/components/docs/editor/schema.ts`: add `@tiptap/extension-italic` (input rule `*x*`, `Mod-i`). Fix the header comment that says "no italic".
- Modify: `src/app/components/docs/editor/behaviour.ts:85`: remove `'Mod-i': () => true`
- Modify: `src/app/components/docs/SelectionBar.tsx`: an Italic button beside Bold, the same component
- Test: `tests/unit/markup.test.ts`, `tests/unit/docs-format.test.ts`, `tests/unit/docs-prose.test.ts`, `tests/unit/docs-readability.test.ts`

**Interfaces:**
- Produces: `Mark` includes `"i"`. `serialize` writes italics as `*…*`, and bold and italic as `***…***`.

- [x] **Step 1: Write the failing tests.**
  - `parse("a *b* c")` gives `b` the `["i"]` mark.
  - `serialize(parse("***x***")) === "***x***"`, and `md("***x***") === "<strong><em>x</em></strong>"`.
  - `md("2 * 3 * 4") === "2 * 3 * 4"` and `md("5*") === "5*"`.
  - `md("*x*") === "<em>x</em>"`.
  - `parseDoc` of `"* one\n* two"` gives `bullets` with 2 items.
  - `parseDoc` of `"a _b_ c"` keeps `"a _b_ c"`, and readability suggests `*b*`. `"file_name_here"` and `"__init__"` get no suggestion.
  - A prose round trip of the italic mark gives `*x*`.
- [x] **Step 2: Run them and see them fail.** Run `npx vitest run tests/unit/markup.test.ts tests/unit/docs-format.test.ts tests/unit/docs-prose.test.ts tests/unit/docs-readability.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement.** Italic flanking rule: `/(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])/g`, run after the triple and double passes.
- [x] **Step 4: Run them and see them pass, then run the full suite.** Run `npm test`. Expected: PASS, with no existing slide output changed except where `*x*` was literally written.
- [x] **Step 5: Check the editor in the browser.** In the dev app, type `*word*` in a doc and press `Mod-i` on a selection, then do the same in an issue description (`IssueBodyEditor` uses the same `DocEditor`). Expected: italic on screen, `*word*` in the saved file.
- [x] **Step 6: Commit.** Message: `Docs: italics as *x*, in the read view, the editor and the file`.

**Done (2026-11-27), with three changes from the plan:**
- **A CommonMark reader instead of regexes.** `src/engine/slides/emphasis.ts` implements CommonMark's rules for `*` (flanking runs, the rule of three). It is the one reader for the markup, `md()` and `plain()`. Chained regexes broke on strings `serialize` can write, such as `**a*b***`. `serialize` also keeps emphasis off edge spaces, and a 500-case random round-trip test pins this.
- **Real italic faces.** Geist and Archivo italics are now self-hosted (`src/fonts.css`, `public/fonts/*-italic.woff2`). Slides set `font-synthesis: none`, so without them italics would have drawn upright. The dev pages now load `fonts.css`, as the app does, instead of Google Fonts, so they measure with production's faces.
- **Italic correction.** A run of italics ends with `.06em` of room (`components.css` for slides and figures, `doc.css` for docs), because condensed display italics lean into the next space.
- **Also:** slides got Italic in the selection bar and ⌘I, through the shared `actionsFor`.

### Task 3: Markdown pipe tables become table figures

**Files:**
- Modify: `src/engine/docs/parse.ts`: `readPipeTable(lines: string[], at: number): { block: FigureBlock; next: number } | null`. A run of lines starting `|`, whose second line is an alignment row (`|---|:--:|`), becomes `{ type: 'figure', kind: 'table', id: '', body: { table } }`.
  - Header cells become `columns[].label`. Alignment becomes `columns[].align`: `:--` left, `:-:` centre, `--:` right, plain `---` none.
  - The other lines become `rows[].cells` as written: `\|` is a literal pipe, short rows are padded with `''`, and extra cells are kept so validation reports them.
  - It returns `null` when line 2 is not an alignment row, and the lines are then a paragraph. `starts()` gains: a line starting `|` ends a paragraph.
- Modify: `src/engine/docs/ops.ts:34-39` `parseText`: allow table figures that came from pipe lines (still refuse `occam:` fences and `raw`)
- Modify: `src/app/components/docs/editor/behaviour.ts:69-75` `clipboardTextParser`: keep table figures in a paste (the editor's figure node takes them through `toNode` with a fresh key)
- Test: `tests/unit/docs-format.test.ts`, `tests/unit/docs-ops.test.ts`

**Interfaces:**
- Produces: a pipe table in any Markdown an agent or a paste gives (create_block, write_doc_text, create_doc, write_issue_body) is a table figure. The file saves it as an `occam:table` fence, as it does any figure.

- [x] **Step 1: Write the failing tests.**
  - A 3×2 pipe table parses to a table figure with 3 column labels and 2 rows.
  - `|:--|:-:|--:|` gives `align` `left`, `centre`, `right`.
  - A short row is padded.
  - `a \| b` in a cell is `a | b`.
  - A paragraph line directly followed by a table gives two blocks.
  - `createText(doc, 'end', table)` succeeds, while an `occam:chart` fence in markdown is still refused.
- [x] **Step 2: Run them and see them fail.** Run `npx vitest run tests/unit/docs-format.test.ts tests/unit/docs-ops.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement** `readPipeTable` and the two call sites.
- [x] **Step 4: Run them and see them pass, then the full suite.** Run `npm test`. Expected: PASS.
- [x] **Step 5: Commit.** Message: `Docs: Markdown tables become table figures`.

**Done (2026-11-27), with three changes from the plan:**
- **A `|` line ends a paragraph only when a real table starts there** (a header plus an alignment row), so a stray line starting with `|` stays words in its paragraph.
- **`parseText` refuses `occam:` fences by their text**, not by "any figure", and clears a pasted table's id so it is given against the doc it lands in (no clash with an existing `table-1`).
- **Pasted figures get a fresh editor key each** (`paste-<uuid>`), so two pasted tables don't share one. A browser test pastes a table, saves, and checks the `occam:table` fence.

### Task 4: Doc tables with no fixed cap, scrolling inside a fixed space

The caps live in three places, and all three move together.
- **The field schema:** `schema.ts:401-402` sets columns to `items.max: 6` and rows to `items.max: 10`.
- **The doc check:** `schema.ts:1340` allows at most 5 columns in a doc.
- **The card the agent reads:** `get_template` with style `"doc"` goes through `guide.ts:16` `docCard`. It shows the slide's "at most 8, plus group headings" and "A 6th column only when…", then adds "may run to 20 rows". That text is why the agent stopped at 10×6.

**Files:**
- Modify: `src/engine/slides/schema.ts`:
  - `Limits` gains `tableCols: number` and `cellError: boolean`. `SLIDE_LIMITS = { tableRows: 8, tableCols: 6, fixedHeight: true, cellError: true }`.
  - `validateComponent` widens `columns.items.max` to `limits.tableCols` as it already widens rows (`:1330-1331`), and replaces the "at most 5" check (`:1340`) with a warning past 8 columns: `table.columns: 9 columns; it scrolls sideways. Fewer reads at a glance.`
  - When `!limits.cellError`, a cell over `CELL_MAX` is a warning, not an error. The check-rows path is `:1018`, and the cell check is wherever `CELL_MAX` is enforced.
- Modify: `src/engine/docs/validate.ts:11`: `DOC_LIMITS = { tableRows: 200, tableCols: 12, fixedHeight: false, cellError: false }`
- Modify: `src/engine/tools/guide.ts:16-24` `docCard`: for a table, the field descriptions for `columns` and `rows` say the doc's limits (`Column headers, left to right; up to 12, and a table wider than the page scrolls.` and `Rows, top to bottom; no fixed cap, and a long table scrolls in its frame.`). This replaces the slide wording and the "may run to 20 rows" rule.
- Modify: `src/engine/docs/figure.ts`:
  - export `FIG_MAX_H = 560` (css px) and `TABLE_COL_MIN = 220` (design px)
  - `tableWidth(cols: number, frame: number): number = Math.max(widthOf('table', frame), cols * TABLE_COL_MIN)`
- Modify: `src/engine/docs/mount.ts` `mountFigure`, for a table: the canvas width is `tableWidth(...)`.
  - If that is wider than `frame / DOC_SCALE`, the scale stays `DOC_SCALE`, so the scaled canvas is wider than the frame and the frame scrolls sideways.
  - The frame's height comes from `fig.offsetHeight * k`, not the width ratio (`size()` gains a `k` parameter).
  - When `fig.offsetHeight * k > FIG_MAX_H`, the frame gets the class `scrolls` and keeps a scroll sizer `div.fig-sizer` sized to the scaled canvas. The canvas is absolute, so the frame needs a child that gives it scroll extent.
- Modify: `src/engine/docs/doc.css`:
  - `.fig-frame.scrolls { max-height: 560px; overflow: auto; overscroll-behavior: contain }`
  - edge fades from the doc's tokens, shown only where content is hidden (`data-more` set by the scroll handler in `mount.ts`)
  - `@media print { .fig-frame.scrolls { max-height: none; overflow: visible } }`
- Test: `tests/unit/docs-validate.test.ts`, `tests/unit/docs-figure-check.test.ts`, `tests/unit/tools-guide.test.ts`, `tests/browser` (a doc page with a 40×9 table)

**Interfaces:**
- Produces: `Limits { tableRows; tableCols; fixedHeight; cellError }`, `FIG_MAX_H`, `TABLE_COL_MIN`, `tableWidth()`.

- [x] **Step 1: Spike sticky headers in the scaled canvas.** On `/src/dev/docs.html` with a 40×9 table, try `position: sticky` on the table header row and first column inside the `transform: scale()` canvas, with the frame as the scroll container, in Chromium and Safari. If it holds in both, the sticky rules go in `components.css` under `.doc-fig .tbl` (inside the canvas, so not `doc.css`). If it fails in either, there are no sticky rules, and the edge fades plus the existing expand dialog carry it. Record the result in the commit message.
- [x] **Step 2: Write the failing tests.**
  - A doc table of 40 rows × 9 columns with one 120-character cell validates with no errors and two warnings (columns, cell).
  - The same body as a slide still errors at 8 rows.
  - `get_template({ style: 'doc', template: 'table' })` contains neither "at most 8" nor "6th column", and does contain "scrolls".
  - Browser: the frame has `scrolls`, `scrollHeight > clientHeight` and `scrollWidth > clientWidth`. Text at 9 columns is the same computed size as at 3 (the scale didn't shrink).
- [x] **Step 3: Run them and see them fail.** Run `npx vitest run tests/unit/docs-validate.test.ts tests/unit/docs-figure-check.test.ts tests/unit/tools-guide.test.ts && npm run test:browser`. Expected: FAIL.
- [x] **Step 4: Implement** the limits, the card, `tableWidth`, the mount changes and the CSS.
- [x] **Step 5: Run them and see them pass.** Same commands. Expected: PASS.
- [x] **Step 6: Look at it at full size** (memory: review every figure at full size). Check `/src/dev/docs.html` with the 40×9 table, in both themes, at `?width=390`, in print preview and in an issue description. Check: nothing clipped, fades only where more is hidden, and the whole table in print.
- [x] **Step 7: Commit.** Message: `Docs: long and wide tables scroll inside the figure, no fixed cap`.

**Done (2026-11-27), with these changes from the plan:**
- **No sticky headers.** The spike failed: inside the scaled, absolute canvas, sticky headers and a sticky first column scroll away (Chromium). The edge fades and Expand carry a long table.
- **`componentFields`** in `schema.ts` builds a doc figure's fields at the doc's limits, and both validation and the agent's card (`describe(id, style, limits)`) read it, so the card can't drift from the checks. The card drops the slide's `Budget:` and `Cells:` rules. The doc guide's "20 rows" sentence and the proposal prompt's "20 rows, 40 characters" are gone too.
- **The cell warning fires past 80 characters, not 40.** 40 is a slide's budget; in a doc, 80 is where a row starts to grow tall.
- **No phone floor for tables.** `tableWidth` is `max(frame / DOC_SCALE, cols × 220)`, not `max(widthOf(…), …)`. A table on a phone wraps at the doc's size instead of shrinking to about 0.33, and scrolls only when its columns need it.
- **Only tables scroll.** A tall cards or steps figure still grows.
- **Print** scales a wide table to the page: in `mountFigure` when print media matches, and on `beforeprint` / `afterprint`.

### Task 5: Write results carry only what changed

**Files:**
- Modify: `src/engine/tools/docs.ts:48-53` `written()`: `blocks` becomes `blocksAround(e.doc, e.ids)`, plus `count: e.doc.blocks.length`. `get_doc` keeps the full list.
- Modify: `tests/unit/doc-tools.test.ts:40-49`: the tests that read the full list from a write read it from `get_doc` instead
- Test: `tests/unit/doc-tools.test.ts`

**Quality is not traded for size.** What shrinks is only the repeated preview of every untouched block. What stays whole-doc:
- `warnings`: validation of the whole doc, as now.
- `suggestions`: readability and figure checks over every block, as now. A problem three sections away still shows on this write.
- `outline`: every heading's id and words (from `outline()` in `parse.ts`), so the agent always knows the doc's shape and where to put the next block.
- `next`: still points at `check_doc` for the judged checks.

**Interfaces:**
- Produces: `blocksAround(doc: Doc, ids: string[]): ReturnType<typeof blocksOf>`, exported from `docs.ts`. It returns the changed blocks and the one before and after each run of them, in doc order, deduplicated. A doc write's result is `{ applied, rev, changed, blocks, count, outline, warnings?, suggestions?, next? }`.

- [x] **Step 1: Write the failing tests.**
  - In a 30-block doc, `write_doc_text` on block 15 returns 3 `blocks` (14, 15, 16), `count: 30` and an `outline` with every heading.
  - `create_block` at `start` returns 2 `blocks`.
  - A readability problem in block 2 still appears in `suggestions` after a write to block 28.
  - The result is under half the size of today's on the 30-block doc (`JSON.stringify(...).length`).
- [x] **Step 2: Run it and see it fail.** Run `npx vitest run tests/unit/doc-tools.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement `blocksAround`.**
- [x] **Step 4: Run it and see it pass, then the agent tests.** Run `npx vitest run tests/unit/doc-tools.test.ts tests/unit/doc-agent.test.ts tests/unit/doc-service.test.ts`. Expected: PASS. If the in-app agent relies on the full list after a write, point its prompt at `get_doc`; don't add code.
- [x] **Step 5: Check quality hasn't slipped.** Run the doc cases of the live agent harness (`tests/agent-harness`, needs the models) before and after, on the same doc prompt. Expected: the same check results on the finished doc, and no more `get_doc` calls than writes saved. If quality drops, stop and bring the numbers to the user before going on.
- [x] **Step 6: Commit.** Message: `MCP: doc writes return the changed blocks, not the whole doc`.

**Done (2026-11-27).** The same three-doc harness (Haiku 5.5), before and after:

| Doc | Calls | Refused writes | `get_doc` | Brief met |
|---|---|---|---|---|
| PRD | 26 → 17 | 5 → 2 | 1 → 0 | yes → yes |
| Legal memo | 14 → 9 | 2 → 1 | 1 → 0 | yes → yes |
| Competitor research | 24 → 28 | 6 → 15 | 0 → 0 | yes → no |

- **Competitor research** first stopped to ask the user a question before any write. On a rerun, every refusal was a figure-field limit or a slide-only field, the same kind as before, and none was a stale or missing id. It missed the brief because it wrote no `##` headings, which is model variance.
- **`table.key`** cost 2 of those refusals: the doc card still offers it, and doc validation refuses it. This is the minor deferred in Task 4.
- **Harness:** `docs-mcp.ts` now retries a dropped connection, as it already retried a model error. Before this, a dropped connection ended the whole run.

### Task 6: `create_doc` takes a whole Markdown document

**Files:**
- Modify: `src/engine/tools/docs.ts:62-72`: optional `markdown`. With it, the blocks are `createText(emptyDoc, 'end', markdown)`, and the result goes through `written()`, so readability and figure suggestions run over the whole doc at once and refusals name the line. The description gains `With markdown, the whole doc in one call: everything after the title.`
- Test: `tests/unit/doc-tools.test.ts`

**Interfaces:**
- Consumes: Task 3 (`parseText` keeps tables), Task 5 (`written()` result).

- [ ] **Step 1: Write the failing test.** `create_doc({ title, markdown })`, with 2 sections, a list, a 25×7 pipe table and an italic, gives blocks heading, paragraph, bullets, heading and table figure, `count` 5, and `suggestions` where readability has any. A bad line gives `bad_input` naming `line N`.
- [ ] **Step 2: Run it and see it fail.** Run `npx vitest run tests/unit/doc-tools.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it and see it pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `MCP: create_doc takes the whole doc as Markdown`.

### Task 7: Agents write an issue's description and comment on it

**Files:**
- Modify: `api/_lib/db-roadmaps.ts:264,281`: `putIssueBody` and `addIssueComment` take `byClient: string` last, in place of the hard-coded `'app'`. `api/_lib/roadmaps.ts:259,277` passes `'app'`. `tests/unit/fake-db-roadmaps.ts` and `tests/unit/db-contract.ts` follow.
- Modify: `api/_lib/roadmaps.ts:259`: move the comment-id one-liner into `export function newIssueCommentId(existing: string[]): string`, used there and by the port.
- Modify: `src/engine/tools/types.ts` `AccountPort`, adding:
  - `putIssueBody(roadmapId: string, issueId: string, body: string, baseRev: number): Promise<{ bodyRev: number } | 'conflict' | 'foreign' | string>`
  - `addIssueComment(roadmapId: string, issueId: string, text: string, replyTo?: string): Promise<IssueComment[] | 'foreign' | string>`
- Modify: `api/_lib/roadmap-service.ts` `roadmapAccount`: implement both with the caller's client
- Modify: `src/engine/tools/roadmaps.ts` `get_issue`: `body` is returned without the stored front matter (the blocks serialized with no `---` head), and the result gains `bodyRev`.
- Create: `src/engine/tools/roadmap-issue-text.ts`: the two tools (one job: an issue's words). Both resolve keys (Task 1), use annotations WRITE, are in group `roadmaps` and scope `roadmap`, and are registered in `src/engine/tools/index.ts`.
  - `write_issue_body { roadmapId, issueId, markdown, baseRev, request }` takes Markdown with no front matter. The server wraps it with the issue's title, parses with `parseDoc` (as `api/_lib/roadmaps.ts:275-277` does), refuses parse errors (`bad_input`, the first error), stores it, and returns `{ bodyRev }`. On `'conflict'`: `ToolError('conflict', 'The description changed since you read it.', 'Read it again with get_issue and write from that.')`.
  - `add_issue_comment { roadmapId, issueId, text, replyTo?, request }` returns `{ comment }`, the new one only.
- Modify: `src/engine/tools/guide-text.ts` roadmap guide: one line, `Put a doc's link in an issue's description to tie them together; docs do not sit under issues.`
- Test: `tests/unit/roadmap-tools.test.ts`, `tests/unit/db-contract.ts`

- [ ] **Step 1: Write the failing tests.**
  - `write_issue_body` with `baseRev` 0 stores the body. `get_issue` returns it with no `---` and with `bodyRev` 1, and the event's `byClient` is the MCP client.
  - A second write with `baseRev` 0 → `conflict`, body unchanged.
  - `add_issue_comment` with a key appends one comment, and `get_issue` shows it.
  - A viewer gets `refused`.
  - Markdown with a pipe table stores a table figure.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run tests/unit/roadmap-tools.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the DB parameter, the port, `get_issue`'s body, and the two tools.
- [ ] **Step 4: Run them and see them pass, then everything.** Run `npm test && npm run build`. Expected: PASS. If a test pins the MCP tool count (`tests/unit/mcp.test.ts`), it rises by 2.
- [ ] **Step 5: Commit.** Message: `MCP: write an issue's description and comment on it`.

### Task 8: Links: paste over words to link them, paste a bare URL to get a pill

**Files:**
- Modify: `src/app/components/docs/editor/schema.ts:88`: `Link.configure({ linkOnPaste: true, … })`, so a URL pasted over selected words links them (still checked by `LINK_URI`)
- Create: `src/app/components/docs/editor/pill.ts`: an inline atom node `urlPill { href }`, drawn with `renderPill`, selected as one unit, deleted with one Backspace. A plain-text paste that is exactly one `https://` URL with an empty selection inserts a pill; with a selection, the link rule wins.
- Modify: `src/engine/docs/prose.ts`: in the text ⇄ nodes conversion, a bare URL becomes a `urlPill` node and goes back to the bare URL
- Modify: `src/engine/components/text.ts`:
  - `export const BARE_URL = /(?<![(\w/\]])https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g`
  - `export function renderPill(href: string): string`: an `a.pill` (`target=_blank`, `rel=noopener noreferrer`) with the lucide `link-2` icon, the host without `www.` and the path cut to 28 characters with `…`. An Occam page URL on the app's origin (`/d/`, `/r/`, `/doc/`) carries `data-page`.
  - `export const prose = (s: unknown): string`: `md` with bare URLs drawn as pills
- Modify: `src/engine/docs/render.ts:31,41,42,44`: doc prose uses `prose`. Figures and slides keep `md`.
- Modify: `src/engine/docs/mount.ts` `mountDoc`: an optional `pageName?: (href: string) => { kind: 'deck' | 'doc' | 'roadmap'; name: string } | null`. When it returns a name, the pill shows the kind's icon and the name. The app passes it from the pages it already holds for the sidebar, in both the doc screen and `IssueBody`.
- Modify: `src/engine/docs/doc.css` `.pill`:
  - inline-flex, 22px high, radius 6px
  - the doc's quiet surface and hairline border
  - body face at 0.9em, icon 13px
  - hover warms the surface (never link-blue), focus-visible ring as shadcn's
  - `white-space: nowrap; max-width: 100%` with ellipsis
- Test: `tests/unit/docs-render.test.ts`, `tests/unit/docs-prose.test.ts`, `tests/browser` (paste)

- [ ] **Step 1: Write the failing tests.**
  - `prose('see https://github.com/salmad/smartchart.')` holds one `a.pill` with href `https://github.com/salmad/smartchart`, followed by `.`.
  - `(https://x.com/a)` keeps both brackets outside the pill.
  - `[words](https://x.com)` stays a plain link.
  - `md()` (slides) leaves a bare URL as text.
  - Prose round trip of a pill gives the bare URL.
  - Browser: select "report", paste `https://x.com/r`, and the file holds `[report](https://x.com/r)`. Paste `https://x.com/r` on an empty line, and the read view shows one `.pill`. Both work in the doc editor and the issue description.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run tests/unit/docs-render.test.ts tests/unit/docs-prose.test.ts && npm run test:browser`. Expected: FAIL.
- [ ] **Step 3: Implement** in order: engine render, prose conversion, editor node, link paste, page names.
- [ ] **Step 4: Run them and see them pass.** Same commands. Expected: PASS.
- [ ] **Step 5: Look at it at full size**, in a doc and an issue description, both themes: a pill mid-sentence, a pill at a line end, and a pill named from an Occam page. Log the critique in `docs/temp/apple-bar-review.md` (memory: Apple-bar review log).
- [ ] **Step 6: Commit.** Message: `Docs: paste a link over words, or paste an address for a pill`.

### Task 9: One formatting line, told to the agent wherever it writes text

**Files:**
- Modify: `src/engine/tools/guide-text.ts`: `export const FORMAT`. The doc guide's Markdown sentence (`:40`) becomes `FORMAT`, so there is one copy.
- Modify: the descriptions of `write_doc_text`, `create_block`, `create_doc`, `write_issue_body`, `add_issue_comment`: each ends with `FORMAT`
- Modify: `src/engine/tools/instructions.ts`: one sentence, `Text is Markdown; every tool that takes it says the exact rules.`
- Test: `tests/unit/tools-guide.test.ts`, `tests/unit/mcp.test.ts`, `tests/unit/budgets.test.ts`

**Interfaces:**
- Produces: `FORMAT`, exactly:
  `Markdown: **bold**, *italic*, [words](https://…); a bare https:// link shows as a pill; ## section, ### subsection, - or 1. lists, > quote, --- divider; a | pipe | table becomes a table figure (change it with update_block). Occam adds [[focus]] for the one phrase to look at.`

- [ ] **Step 1: Write the failing tests.** Each of the five descriptions contains `FORMAT`. The doc guide contains it exactly once. `instructions.length < 2000`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run tests/unit/tools-guide.test.ts tests/unit/mcp.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and see them pass, with the budgets.** Run `npx vitest run tests/unit/tools-guide.test.ts tests/unit/mcp.test.ts tests/unit/budgets.test.ts`. Expected: PASS. If a budget fails, shorten that tool's own description, never `FORMAT`.
- [ ] **Step 5: Commit.** Message: `MCP: one formatting line on every tool that takes text`.

### Task 10: Verify, then ship with the user's yes

- [ ] **Step 1: Check everything.** Run `npm run lint && npm run build && npm test && npm run test:browser`. Expected: all PASS.
- [ ] **Step 2: Ask the user** to push to main, and where the end-to-end run may write. Offer a new scratch roadmap and doc in their workspace, deleted afterwards, rather than "MVP launch".
- [ ] **Step 3: On their yes, push and wait** for the Vercel production deploy to show Ready.
- [ ] **Step 4: Replay the user's session through the production connector, in the agreed place.**
  - `get_issue` with a key.
  - `write_issue_body`: a doc link, a pill, an italic and a pipe table.
  - `add_issue_comment`.
  - `create_doc` with 3 sections and a 25×7 pipe table.
  - One `write_doc_text`, confirming its result is small.
  Expected: every call succeeds, and the doc opens with the table scrolling in its frame. Clean up the scratch pages as agreed.
