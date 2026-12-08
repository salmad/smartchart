---
description: "Task list for tables, pivots and linked figures"
---

# Tasks: Tables, pivots and linked figures

**Input**: Design documents from `specs/002-tables-pivots/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Required. The constitution (VII) makes behaviour changes test-first: each test task is written and seen
failing before the task that makes it pass.

**Organization**: Grouped by user story (US1–US6 in spec.md) so each can be built and checked on its own. Delivery
phases from plan.md: Phase 1 (the table) = US1 + US2, Phase 2 (pivots) = US3, Phase 3 (linked figures) = US4 + US5;
US6 closes the agent loop across all three.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1–US6 from spec.md

---

## Phase 1: Setup

- [X] T001 Branch `002-tables-pivots` off `main` (owner's go-ahead; git is on `001-agent-drawn-diagrams` today) and confirm `npm test`, `npm run lint`, `npm run build` give the same results as on `main`; record any failures that predate this work in `docs/temp/tables-pivots-baseline.md`
- [X] T002 [P] Write `tests/fixtures/tables.ts`: `ROADMAP_STATE` (all built-ins, sprints, sub-rows, dates, three fields) and `INVESTORS_STATE` (the Investor CRM preset's fields from data-model.md `Preset`, twelve rows across every stage including two with no stage, cheques 250000–2000000, Last contact dates, Start and Due off), both as `RoadmapState`
- [X] T003 [P] Turn the scratch measure into `tests/unit/table-tools-budget.test.ts`: sum of `JSON.stringify(mcpView(t)).length` for tools in group `roadmaps` today (13,782) asserted ≤ 13,782, switched to group `tables` in T024; add a `get_guide roadmap` token cap to `tests/unit/budgets.test.ts` at today's value

---

## Phase 2: Foundational (blocks every story)

**Purpose**: the table's new settings, stored and synced through the existing op, and the view settings split. Covers
data-model.md `Table.builtins`, `Table.layout`, `TableLayout.columns`, `TableLayout.title`, `TableLayout.keys`,
`ViewSettings.hidden`.

- [X] T004 [P] Tests in `tests/unit/table-settings.test.ts`: `{ op: 'roadmap', builtins }` and `{ op: 'roadmap', layout }` apply and refuse per data-model.md `Table.builtins` and `TableLayout.columns` / `TableLayout.title` (each enabled built-in and field exactly once, widths 60–640, title 1–40 characters); switching a built-in on appends it to `layout.columns`, off removes it, and keeps every stored value; adding or deleting a field updates `layout.columns`
- [X] T005 Add `BuiltinId`, `TableLayout`, `Roadmap.builtins`, `Roadmap.layout`, `Roadmap.pivots` (typed, unused until US3) to `src/engine/roadmaps/types.ts`; `BUILTINS` and what each enables (data-model.md "Built-in → what it enables") in new `src/engine/roadmaps/builtins.ts`; extend the `roadmap` op and its validation in `src/engine/roadmaps/ops.ts` until T004 passes; give `INVESTORS_STATE` in `tests/fixtures/tables.ts` `builtins: []` and the preset's layout
- [X] T006 [P] Tests in `tests/unit/table-migration.test.ts` (against the local test database helper used by the roadmap service tests): an existing roadmap reads back with all six built-ins on, `layout.columns` = today's default order, `layout.title` "Title", `layout.keys` true, `pivots` []
- [X] T007 Migration in `api/_lib/db.ts` (`builtins`, `layout`, `pivots` jsonb on `roadmaps`, defaults per data-model.md `Table.builtins`/`Table.layout`/`Table.pivots`); read and write them in `toRoadmap` and the roadmap writes in `api/_lib/db-roadmaps.ts`; until T006 passes
- [X] T008 [P] Tests in `tests/unit/view-settings.test.ts`: `mergeView` converts an old saved view (hidden = table columns not in the old `columns`) per data-model.md `ViewSettings.hidden`; columns shown = `layout.columns` minus `hidden`; filters, sort and grouping offer only columns that are on
- [X] T009 Replace `ViewSettings.columns` with `hidden` in `src/engine/roadmaps/view.ts` and `src/app/components/roadmap/useViewSettings.ts`; `liveColumns` reads `layout.columns`; delete the append-new-fields code in `src/app/components/roadmap/RoadmapScreen.tsx` (around line 122); `DisplayMenu.tsx` toggles `hidden`; until T008 passes

**Checkpoint**: every existing roadmap opens exactly as before (quickstart Phase 1 step 1).

---

## Phase 3: User Story 1 - Make an investor CRM in minutes (P1) 🎯 MVP

**Goal**: a CRM table made from a preset, fields added and edited from the header, every new type, the table tools.
**Independent test**: quickstart.md Phase 1 steps 3–6 and 8.

- [X] T010 [P] [US1] Tests in `tests/unit/table-fields.test.ts`: `url`, `email`, `checkbox` values accepted and refused per data-model.md `Field.type`; number `format` only on number fields and currency needs a symbol per data-model.md `Field.format`; type changes convert or refuse with the count per research.md R4 and contracts/check-messages.md
- [X] T011 [US1] Extend `FieldType`, `FieldValue` (boolean) and `FieldDef.format` in `src/engine/roadmaps/types.ts`; value checks, type-change conversion in `src/engine/roadmaps/fields.ts`; checkbox presence filters and grouping in `src/engine/roadmaps/view.ts`; `toIssue` in `api/_lib/db-roadmaps.ts` passes booleans through; Website in `tests/fixtures/tables.ts` becomes `url` with the Cheque format; until T010 passes
- [X] T012 [P] [US1] Tests in `tests/unit/number-format.test.ts` (`table-format.test.ts` already tests slide table cells): `numberText` gives "£1.5m", "£500k", "25%", "1,200"; `unitFor(values, format)` picks one unit for a column; output parses back through R11's `numbersIn` in `src/engine/agent/checks.ts`
- [X] T013 [US1] Implement `numberText` and `unitFor` on the chart's `fmt` in new `src/engine/roadmaps/format.ts` (research.md R5) until T012 passes
- [X] T014 [P] [US1] Tests in `tests/unit/table-presets.test.ts`: `blank`, `roadmap`, `investors` match the table in data-model.md `Preset` (built-ins, fields, `TableLayout.title`, `TableLayout.keys`) and each passes `checkFieldDefs` and the layout validation
- [X] T015 [US1] Presets as data in new `src/engine/roadmaps/presets.ts` (research.md R13) until T014 passes
- [X] T016 [P] [US1] Cells for url (domain, opens in a new tab), email (mail link), checkbox (tick, Space toggles) and formatted numbers in `src/app/components/roadmap/cells/`, using `numberText`
- [X] T017 [P] [US1] Browser tests in `tests/browser/table-header.spec.ts`: ＋ → type → name adds a focused column in ≤ 3 actions (SC-002); a header menu by keyboard (arrows, Enter, Escape, focus returns, SC-009); rename, change type (refusal shown), number format, sort, filter, group by, hide from my view, delete with the filled-cell count; drag to reorder and edge resize persist for a second member; no settings dialog anywhere
- [X] T018 [US1] `FieldTypeMenu.tsx` (the type list with `FieldIcon`, shared by ＋ and change type) and `TableHeader.tsx` (＋ menu, header menu on `DropdownMenu`/`MenuParts`, drag to reorder, edge resize writing `layout.columns`, title header rename writing `layout.title`) in `src/app/components/roadmap/`; wire into `IssueTable.tsx`; move option editing and the delete confirmation out of `FieldsEditor.tsx` and delete it; until T017 passes
- [X] T019 [US1] New-page menu: `NewRoadmap.tsx` becomes the table picker (name; Blank, Roadmap, Investor CRM; prefix made from the name, never asked) and "Table" replaces "Roadmap" in user-facing text in `src/app/components/sidebar/`, `EmptyRoadmap.tsx`, `TopBar.tsx` and the page menus; row keys follow data-model.md `TableLayout.keys`
- [X] T020 [P] [US1] Tests in `tests/unit/table-tools.test.ts` (replacing `tests/unit/roadmap-tools.test.ts`): `create_table` with each preset; `set_table` fields with every type and format; `write_rows` create, update, move, delete, restore by key with per-row refusals; `list_rows`, `get_row`, `write_row_text`, `add_row_comment`; old tool names absent (contracts/table-tools.md)
- [X] T021 [US1] Rewrite the tools in `src/engine/tools/tables.ts`, `table-writes.ts`, `table-text.ts` (group `tables`, one- or two-line descriptions) replacing `roadmaps.ts`, `roadmap-writes.ts`, `roadmap-tree-writes.ts`, `roadmap-issue-text.ts`, `roadmap-view.ts`, `roadmap-input.ts`; register in `src/engine/tools/index.ts`; update `api/_lib/roadmap-service.ts`; until T020 passes
- [X] T022 [US1] Move every rule, value format and example out of the tool descriptions into the table guide (`get_guide("table")`) in `src/engine/tools/guide-text.ts` and `guide.ts`; `INSTRUCTIONS` in `src/engine/tools/instructions.ts` says tables (stays < 2,000); budget test in `tests/unit/budgets.test.ts` renamed to the table guide
- [X] T023 [US1] Update every reference to the old names: `tests/unit/tools-registry.test.ts` and its snapshot, `tests/mcp-eval/`, `tests/agent-harness/`, `public/agents/occam/SKILL.md`
- [X] T024 [US1] Switch `tests/unit/table-tools-budget.test.ts` to group `tables` (≤ 13,782) and make it pass by trimming descriptions

**Checkpoint**: MVP. A CRM by hand and by agent; stop and show the owner.

---

## Phase 4: User Story 2 - The roadmap is a table, and keeps working (P1)

**Goal**: built-ins switchable, views that follow the columns, the roadmap unchanged.
**Independent test**: quickstart.md Phase 1 steps 1, 2 and 7.

- [X] T025 [P] [US2] Tests in `tests/unit/table-builtins.test.ts`: with `sprint` off rollover does not run and sprint writes are refused (contracts/check-messages.md); with `subrows` off `issueTree` returns every row at top level and `parentId` is kept; with `status` off "hide done", progress and status checks are not offered; roadmap checks in `checks.ts` skip checks whose built-ins are off
- [X] T026 [US2] Gate `rolloverDue` and refuse writes to off built-ins in `src/engine/roadmaps/ops.ts`; flat tree in `src/engine/roadmaps/tree.ts`; gate checks in `src/engine/roadmaps/checks.ts` and `rollup.ts`; a saved view's sort, grouping and chips on a built-in that is off stop applying (as `liveGroupBy` drops deleted fields), and a column hidden before its built-in went off stays hidden when it comes back (today `mergeHidden` drops ids that are not columns); until T025 passes
- [X] T027 [P] [US2] Tests in `tests/unit/view-needs.test.ts`: `viewNeeds(roadmap, layout)` in `src/engine/roadmaps/builtins.ts` returns nothing for Gantt with `start` and `due` on, and names both when either is off (never a date field); Sprints needs `sprint`; Matrix needs a choice field or `status`; Checks needs `status`
- [X] T028 [US2] Implement `viewNeeds` in `src/engine/roadmaps/builtins.ts` until T027 passes; the Gantt's date logic in `gantt.ts` stays as it is
- [X] T029 [P] [US2] Browser tests in `tests/browser/table-builtins.spec.ts`: an existing roadmap shows every view and column as before; switching each built-in off and on via ＋ "Built-in" and the header's "Switch off" hides and restores columns, views and values; the Gantt with Start or Due off names both and switching them on draws it; a Last contact field never makes a bar; a view missing its columns names what it needs and offers to switch on or add it
- [X] T030 [US2] "Built-in" section in the ＋ menu and "Switch off" in built-in header menus (`TableHeader.tsx`); view switcher offers only views whose parts exist and `ViewNeeds.tsx` (new) for the empty state, in `src/app/components/roadmap/RoadmapScreen.tsx` and `TopBar.tsx`; Matrix asks for a choice column when there is none; until T029 passes
- [X] T031 [US2] `set_table` `builtins` and `layout` in `src/engine/tools/table-writes.ts` with a test in `tests/unit/table-tools.test.ts`; table guide line on built-ins; budget test still green

**Checkpoint**: Phase 1 of delivery complete (quickstart.md Phase 1 in full).

---

## Phase 5: User Story 3 - See the pipeline by stage as a pivot (P2)

**Goal**: named pivots saved with the table, shown as views, computed by one engine function.
**Independent test**: quickstart.md Phase 2.

- [X] T032 [P] [US3] Tests in `tests/unit/pivot.test.ts` on `INVESTORS_STATE`: sum of Cheque by Stage matches a hand count; count with a split by Owner; avg/min/max; month and quarter buckets with empty buckets between; "No stage" last; group order per research.md R7; every row counts once including sub-rows; filters via chips; `unit` "£{v}m"; a pivot whose field is gone is broken with the reason; validation of data-model.md `Pivot.name`, `Pivot.rows`, `Pivot.split`, `Pivot.value`, `Pivot.chips`, `Pivot.form` (number form needs no rows and no split)
- [X] T033 [US3] Implement `pivotResult` and `checkPivot` in new `src/engine/roadmaps/pivot.ts` (reusing `chipMatches` from `view.ts`) until T032 passes
- [X] T034 [P] [US3] Tests in `tests/unit/pivot-body.test.ts`: `pivotBody` gives a chart (`kind: 'bars'`, one series per split value, `mark: 'auto'`, `stacking: 'auto'`, `format`), a table (label column, split columns, Total row styled `total`) and a number (`fmt` of the total, caption = pivot name) per data-model.md `PivotResult`; each body passes `validate` in `src/engine/slides/schema.ts` for chart, table and number templates
- [X] T035 [US3] Implement `pivotBody` in `src/engine/roadmaps/pivot.ts` until T034 passes
- [X] T036 [P] [US3] Tests in `tests/unit/table-settings.test.ts`: `{ op: 'roadmap', pivots }` stores pivots per data-model.md `Table.pivots` (at most 20, names unique case-insensitive); deleting a field leaves dependent pivots broken, undo restores them
- [X] T037 [US3] Pivots in the `roadmap` op and its validation in `src/engine/roadmaps/ops.ts`; persisted via `api/_lib/db-roadmaps.ts`; until T036 passes
- [X] T038 [P] [US3] Browser tests in `tests/browser/table-pivots.spec.ts`: ＋ Pivot makes "Pipeline by stage" (rows Stage, sum of Cheque, filter Stage is not Passed, chart) visible to a second member; the editor says every row counts, sub-rows too; switching show-as between table, chart and number; a broken pivot names what is missing; `layout: 'pivot:<id>'` falls back to Table when the pivot is deleted
- [X] T039 [US3] `PivotView.tsx` (renders `pivotBody` through the doc figure renderer, always live) and `PivotEditor.tsx` (rows, split, value, filters, show as, from the view bar; grouped controls) in `src/app/components/roadmap/`; pivots in the view switcher after the fixed views with "＋ Pivot"; `ViewSettings.layout` `pivot:<id>` in `view.ts` and `useViewSettings.ts`; until T038 passes
- [X] T040 [P] [US3] Tests in `tests/unit/table-tools.test.ts`: `write_pivot` create, update, delete with refusals from contracts/check-messages.md; `get_pivot` returns the definition, the result as a table body, and `broken`
- [X] T041 [US3] `write_pivot` and `get_pivot` in new `src/engine/tools/pivots.ts`; table guide section on pivots (the word Pivot, never summary); budget test still green; until T040 passes

**Checkpoint**: Phase 2 of delivery complete.

---

## Phase 6: User Story 4 - Put the pipeline in the investor update doc (P2)

**Goal**: a doc figure linked to a pivot, changed only by Recalculate.
**Independent test**: quickstart.md Phase 3 steps 1–3, 5 and 6 in a doc.

- [X] T042 [P] [US4] Tests in `tests/unit/linked-merge.test.ts`: `mergeLinked(body, form, newBody)` replaces and keeps exactly per contracts/linked-figure.md for chart, table and number; dropped marks listed; `diffValues` gives `changed` (labels, formatted old → new, at most 12 then "and N more") per data-model.md `LinkedFrom.changed`; identical data gives no `changed`
- [X] T043 [US4] Implement `LinkedFrom`, `mergeLinked`, `diffValues` in new `src/engine/linked.ts` until T042 passes
- [X] T044 [P] [US4] Tests in `tests/unit/linked-schema.test.ts`: `from` accepted on chart, table and number slides and doc figures with data-model.md `LinkedFrom.table`, `LinkedFrom.pivot`, `LinkedFrom.form` (must match the template or kind), `LinkedFrom.at`; refused elsewhere with the contracts/linked-figure.md message; rendering ignores `from` (HTML identical with and without)
- [X] T045 [US4] Allow `from` on the chart, table and number templates in `src/engine/slides/schema.ts` (doc figures follow through `src/engine/docs/validate.ts`); `Slide.from` in `src/engine/types.ts`; until T044 passes
- [X] T046 [P] [US4] Tests in `tests/unit/recalculate.test.ts`: `recalculate` with `from` links and fills a doc figure; with no table change only `at` moves; after a change it writes `changed` and returns L1 in `next`; refusals (source missing, pivot broken, form no longer fits, other workspace, no write access) per contracts/check-messages.md; `all` recalculates every linked figure in a doc; a write with `from` but not through `recalculate` is refused
- [X] T047 [US4] Implement `recalculate` in new `src/engine/tools/recalculate.ts` (reads the table via `roadmap-service`, computes with `pivotResult`/`pivotBody`, merges with `mergeLinked`, writes through the doc service so versions record it) and refuse direct `from` writes in the doc write path; until T046 passes
- [X] T048 [P] [US4] Tests in `tests/unit/linked-checks.test.ts`: L1 on a doc figure with `changed`; L2 when a write changes a linked figure's data; L3 when marks were dropped; a write that edits the caption removes `changed` (contracts/check-messages.md)
- [X] T049 [US4] L1, L2, L3 in `src/engine/docs/checks.ts`; drop `from.changed` on caption edits in the doc write path; until T048 passes
- [X] T050 [P] [US4] Browser tests in `tests/browser/linked-doc.spec.ts`: insert "From a table" (pick table, pivot, form; select-then-confirm); the source line shows in edit mode only; changing the table changes nothing in the editor, read view, share link or PDF (SC-005); Recalculate updates and lists changes; editing the caption clears L1; Unlink keeps the figure; a deleted pivot shows "Source table not found" with Recalculate disabled
- [X] T051 [US4] `TablePicker.tsx` and `LinkedSource.tsx` (new, in `src/app/components/`) wired into the doc slash menu and figure chrome (`src/app/components/docs/SlashMenu.tsx`, `FigureEdit.tsx`); Recalculate and Unlink call tools through `api/_lib/app-tool.ts`; until T050 passes

**Checkpoint**: an investor update doc with a live-on-request pipeline chart.

---

## Phase 7: User Story 5 - Put the pipeline on a board slide (P3)

**Goal**: linked chart, table and number slides, with the title warning.
**Independent test**: quickstart.md Phase 3 steps 4, 5 and 7.

- [X] T052 [P] [US5] Tests in `tests/unit/linked-checks.test.ts`: L1 on a consulting slide asks about the title, on pitch about the subtitle; a write that changes the title, subtitle or takeaway removes `changed`; R11 still fires when a recalculation removes a headline figure; no L1 after a no-change recalculation (SC-006)
- [X] T053 [US5] L1, L2, L3 in `src/engine/agent/checks.ts`; drop `from.changed` on title, subtitle and takeaway edits in the deck write path (`api/_lib/deck-service.ts`); `recalculate` handles slides and `all` in a deck; until T052 passes
- [X] T054 [P] [US5] Browser tests in `tests/browser/linked-slide.spec.ts`: "From a table" on a chart, table and number slide; present mode, share link and PDF show the stored figures; Recalculate, L1 in the checks popover, edit the title, L1 clears; a hand edit of a bar value shows L2
- [X] T055 [US5] "From a table" for chart, table and number slides in edit mode (`src/app/components/AddSlide.tsx` and the slide edit bar) using `TablePicker`; `LinkedSource` under the slide body in edit mode only (`SlideView.tsx`/`Stage.tsx`); until T054 passes
- [X] T056 [US5] Review-page starters for a linked chart, table and number slide (data from `INVESTORS_STATE` via `pivotBody`, `from` set) in the dev review page, not the gallery; check each at full size with `/src/dev/review.html?only=<i>&full=1` in consulting and pitch, Ink and Paper, against the same data hand-made (SC-007); log findings in `docs/temp/apple-bar-review.md`

**Checkpoint**: Phase 3 of delivery complete.

---

## Phase 8: User Story 6 - Agents do all of it (P3)

**Goal**: the whole loop over MCP with the detail loaded only when needed.
**Independent test**: quickstart.md Phase 3 step 8 and the agent steps of each phase.

- [X] T057 [P] [US6] Tests in `tests/unit/linked-tools.test.ts`: `get_deck`, `read_slide`, `get_doc` show `from` (table name, pivot name, `at`, `changed`); `recalculate` results carry per-figure outcomes and L1 in `next`
- [X] T058 [US6] Show `from` in `src/engine/tools/decks.ts`, `slides.ts`, `docs.ts` read results; table guide section on linked figures and recalculate in `guide-text.ts`; until T057 passes
- [X] T059 [US6] Add the User Story 6 request as cases in `tests/mcp-eval/` (make the CRM, pivot, link into a doc; recalculate a deck) and `tests/agent-harness/`; run against local `/mcp/v1` and record the result in `docs/temp/tables-pivots-mcp.md` (SC-008)
- [X] T060 [US6] Confirm FR-033/FR-034/SC-010: budget test green with every table tool registered; a slide-only agent session's tool list has no more table text than the 2026-12-05 baseline; note the measured size in the budget test's comment

---

## Phase 9: Polish

- [X] T061 Design review of the table header, menus, pivot editor and linked-figure chrome against the Apple bar; log in `docs/temp/apple-bar-review.md` and fix at the component
- [X] T062 Performance: a pivot over 2,000 rows and Recalculate of 30 linked slides in one request against the plan's goals; note results in `docs/temp/tables-pivots-baseline.md`
- [ ] T063 Add "Import from Airtable, CSV or Sheets" and "custom status stages" to `docs/product/FUTURE.md`; mark `docs/superpowers/specs/2026-12-05-tables-pivots-design.md` as background to this spec
- [ ] T064 Run quickstart.md in full; `npm test`, `npm run lint`, `npm run build`, `npm run test:browser`; report failures plainly, separating ones that predate this work (T001)

---

## Dependencies and execution order

- Phase 1 → Phase 2 → US1 (MVP) → US2. US3 needs Phase 2 and the field types and formats from US1 (T011, T013). US4
  needs US3's `pivotResult`/`pivotBody`. US5 needs US4's `linked.ts`, schema and `recalculate`. US6 needs US1, US3, US4
  and US5. Polish last.
- Within each phase, a test task comes before the task that makes it pass.
- The budget test (T003, T024) stays green from T024 on; every later tool task re-runs it.

## Parallel opportunities

- T002 and T003 together; T004, T006, T008 test files together.
- US1: T010, T012, T014, T016, T017, T020 can be written together; T011/T013/T015 then T018/T019/T021.
- US2: T025, T027, T029 together.
- US3: T032, T034, T036, T038, T040 together.
- US4: T042, T044, T046, T048, T050 together.
- Once US3 is done, US4 (docs) and the engine half of US5 (T052–T053) can proceed side by side in different files.

## Implementation strategy

MVP first: Phases 1–3 give a CRM table by hand and by agent; stop and show the owner. Then US2 completes delivery
phase 1 (the roadmap as a table), US3 is delivery phase 2 (pivots), US4 and US5 are delivery phase 3 (linked figures), and
US6 closes the agent loop. Executed inline by the session model, stopping at each phase boundary for the owner.
