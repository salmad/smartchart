---
description: "Tasks for Alternatives to a slide or doc block"
---

# Tasks: Alternatives to a slide or doc block

**Input**: `specs/003-alternatives/` — [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Required. Constitution VII: every behaviour change starts with a failing test. Each test task below is written
first, run, and seen to fail before the task after it starts. Vitest lives in `tests/unit`, Playwright in
`tests/browser`.

**Organisation**: The five phases of plan.md, in build order (round 4: slides, then live decks and MCP, then docs).
Each phase ends shippable and is a stop point for review. Story labels map to spec.md: US1 slides on demand, US2 doc
blocks, US3 the room sees one slide, US4 close calls, US5 MCP, US6 richer default.

**Format**: `- [ ] T### [P?] [US?] Description with file path`. [P] = different files and no dependency on an
unfinished task.

**Naming**: the app, the tools and the code all say **alternatives** (`alts` in code) and "k of N". "Versions" stays page
history.

---

## Phase 1: Engine and slides on demand (US1, US3) — MVP

**Goal**: a maker presses Alternatives on a content slide, steps through up to 4 alternatives in place with ↑ ↓, keeps or
dismisses them; present, share and PDF show only the selected one.

**Independent test**: quickstart §1 and §2. On any content slide: Alternatives → marker "1 of N" → ↓ ↑ → Dismiss → Keep →
one "Kept: <label>" version; deck count unchanged; present and share link show the selected alternative with no `alts`
in the response.

### 1a. Foundation (blocks every later phase)

- [X] T001 [P] Write failing tests for the alternatives model in tests/unit/alternatives.test.ts: `Meta` shape and
  limits (data-model.md `Meta.id` "a_" prefix and unique, `Meta.axis`, `Meta.label` ≤ 40, `Meta.why` ≤ 120, `Meta.by`,
  `Meta.trigger`, `Meta.at`, `Meta.warnings`); `labelFor(axis, template)` gives the menu name for form, "<name> ·
  fuller" / "Spare" for depth; `add` creates `alts` with an `original` meta on first use, refuses past 4 in all
  (data-model.md `Alts.others` 1–3), refuses a candidate whose slide hash matches an existing one, refuses cover /
  section / agenda slides; `show` swaps `item.slide` and meta with the chosen other; `keep` removes `alts` and leaves
  the slide; `dismiss` removes one, shows the next when the shown one goes, and removes `alts` when one is left
- [X] T002 Implement src/engine/alternatives.ts (framework-free): types `Meta`, `Alts`, `Axis`, `Trigger`; `labelFor`;
  pure ops `add`, `show`, `keep`, `dismiss`, `countOf`; `alts` absent when only one alternative
  (data-model.md `Item.alts` invariants). Make T001 pass
- [X] T003 [P] Write failing tests in tests/unit/store.test.ts and tests/unit/merge.test.ts: `Item.alts` survives
  `deckBody` / `toSaved` round trip; `mergeDecks` treats an item whose `alts` changed as changed (`same()` compares
  `slide` and `alts`); an edit to `item.slide` leaves `alts.others` untouched
- [X] T004 Add `alts?: Alts` to `Item` in src/app/state.ts (data-model.md `Item.alts`) and make `same()` in
  src/app/store.ts compare `alts`. Duplicate slide keeps only the selected alternative (spec edge case). Make T003 pass
- [X] T005 [P] Write failing tests in tests/unit/versions.test.ts and tests/unit/versions-app.test.ts: `treeOf` hashes
  `item.slide` alone when there are no `alts` (existing hashes unchanged, checked against a fixture hash) and
  `{slide, alts}` when there are; `slidesOf` / `itemsOf` read both blob shapes back into items; `diffTrees` marks an
  alternatives-only change as a slide change
- [X] T006 Implement the two blob shapes in src/engine/versions.ts and src/app/versions.ts (research.md R3). Make T005
  pass
- [X] T007 [P] Write failing tests in tests/unit/tools-core.test.ts: `docFromData` / `dataFromDoc` in
  src/engine/tools/doc.ts carry `alts` on `DocSlide` (data-model.md `DocSlide.alts`) instead of dropping them;
  `update_slide` on a slide with alternatives changes only the shown one
- [X] T008 Carry `alts` through `docFromData` / `dataFromDoc` in src/engine/tools/doc.ts and the `DocSlide` type in
  src/engine/tools/types.ts. Make T007 pass

### 1b. The room sees one slide (US3)

- [X] T009 [P] [US3] Write failing tests in tests/unit/state.test.ts and a new case in tests/unit/rest.test.ts (or the
  share test beside `publicDeck`): `deckOf` and `publicDeck` in api/_lib/share.ts return the selected slide only and
  the response JSON contains no `alts` key
- [X] T010 [US3] Make `publicDeck` in api/_lib/share.ts strip `alts` from items it returns (it already maps to
  `i.slide`; ensure nothing else leaks). Make T009 pass
- [X] T011 [P] [US3] Write failing Playwright tests in tests/browser/alternatives-room.spec.ts: a seeded deck with slide
  2 holding 3 alternatives and #3 selected; present (F), presenter (P), PDF print view, share link and a viewer account
  each show #3 with no chip, rail or bar (SC-005)
- [X] T012 [US3] (No change needed: T011 passed on its first run, as every reader takes `item.slide`; the viewer GET and blob routes did leak and are fixed under T010.) Fix any reader that T011 shows leaking (src/app/components/Present.tsx, Presenter.tsx, PrintDeck.tsx,
  ViewDeck.tsx, Shared.tsx): they read `item.slide` only and render no marker. Make T011 pass

### 1c. The marker, ↑ ↓, Keep and Dismiss in the editor (US1)

- [X] T013 [P] [US1] (Done as reducer actions tested in tests/unit/state.test.ts, plus the keys in tests/browser/alternatives.spec.ts.) Write failing tests for keys in tests/unit/keys.test.ts: ↑ ↓ map to show previous / next
  alternative of the selected slide, are inert with none, are inactive in editable fields; ← → unchanged
- [X] T014 [P] [US1] Write failing Playwright tests in tests/browser/alternatives.spec.ts (seeded deck, no model calls):
  strip tile shows grey "k/N" chip and stack edges; stage shows the dot rail; `AlternativesBar` shows "k of N", label,
  why, Dismiss, Keep under the stage; ↓ ↑ swap in place and ← → still change slide; deck numbering unchanged; nothing
  shifts when the bar appears (bounding boxes of stage and strip equal before and after); Dismiss drops one; Keep
  removes the marker and the Versions panel shows one "Kept: <label>" version; Undo (restore previous version) brings
  the alternatives back (FR-007)
- [X] T015 [US1] Create src/app/components/AlternativesBar.tsx per contracts/ui.md: shadcn `Button`s, raise colour pill
  with line-2 ring (same parts as the strip's Undo toast, no copied class strings), `role="group"`, aria-labels,
  generating state "Finding alternatives…" with Keep and Dismiss disabled. No inline styles
- [X] T016 [US1] Add the grey chip and stacked edges to src/app/components/Strip.tsx (Tile.tsx is the gallery's starter tile) (chip click steps
  down), and the decorative dot rail to src/app/components/Stage.tsx, in already-reserved space
- [X] T017 [US1] Wire state in src/app/components/Editor.tsx (and src/app/useAppState.ts if state lives there): ↑ ↓
  call `show`; Keep / Dismiss call `keep` / `dismiss` and save with history label "Kept: <label>"; `show` folds into
  the next autosave. Make T013 and T014 pass

### 1d. Generating alternatives: toolbar and chat (US1)

- [X] T018 [P] [US1] Write failing tests in tests/unit/agent-alternatives.test.ts for `makeAlternatives()` with stubbed Jev,
  `agentStep` and `measure`: form candidates come from runner-up templates with p ≥ 0.15, excluding templates already
  present and cover / section / agenda, at most 2; one depth candidate (fuller, or spare when already full); every
  candidate runs `checkWrite` strict plus at most 2 shorten rounds; failures and hash duplicates are dropped with
  reasons; labels come from `labelFor`, the model writes only `why` (data-model.md `Meta.label`, `Meta.why`); model
  calls run in parallel, measuring one at a time; all fail → empty result with reasons
- [X] T019 [US1] Implement `makeAlternatives()` in src/engine/agent/alternatives.ts (research.md R5), reusing template cards,
  `exampleFor`, `CAPABILITIES` (src/engine/slides/capabilities.ts), `checkWrite` (src/engine/agent/write.ts) and the
  shorten loop. Prompt: same message, every figure kept, nothing invented (FR-013). Make T018 pass
- [X] T020 [P] [US1] Write failing tests in tests/unit/pre.test.ts and tests/unit/agent.test.ts: intent `alternatives` is
  classified from "show me other ways to show this"; the turn calls `makeAlternatives` on the selected slide, adds results via
  `add` with `trigger: 'asked'`, and the reply is one sentence; no candidate → reply says no other way fits and no
  `alts` are added
- [X] T021 [US1] Add intent `alternatives` to src/engine/agent/pre.ts and handle it in src/engine/agent/agent.ts. Make
  T020 pass
- [X] T022 [US1] Add the **Alternatives** button to the stage toolbar beside Edit and Comment (src/app/components/Stage.tsx
  or its toolbar part): hidden on cover / section / agenda, disabled while a turn runs, shows the generating state,
  toast "No other way fits this slide." on empty result. Extend tests/browser/alternatives.spec.ts with a stubbed
  model route to cover it (test first)
- [X] T023 (Build, unit 2324 passed, browser 355 passed; 3 roadmap-gantt/settings-menu failures also fail without this work. Lint: 12 problems, all in files this phase did not touch, same count before. Real-model check run on 2026-12-09 signed in on localhost: it found that Jev is near one-hot on the slide's own template, so form runner-ups now come from asking Jev over the templates not already there; drafts that fail checks go back to their writer once; each depth is made once; Alternatives skips the re-check and nudge. Routing: 'as a table' stays change_template 0.99, open asks go to alternatives 0.94-0.97.) [US1] Run `npm run build`, `npm run lint`, `npm test`, `npm run test:browser`; then quickstart §1–§2 by hand
  with real models, and render each alternative type (big number, table, fuller chart, spare) at full size in both
  styles and both themes (`/src/dev/review.html?only=<i>&full=1`); log findings in docs/temp/apple-bar-review.md.
  **Stop for review.**

**Checkpoint**: Phase 1 shippable. US1 and US3 work; doc proposals still exist untouched.

---

## Phase 2: Live decks and MCP (US5)

**Goal**: an agent adds alternatives over MCP and the open deck shows them within about 12 seconds; agents read and,
when asked, choose alternatives.

**Independent test**: quickstart §4.

- [X] T024 [P] [US5] Write failing tests in tests/unit/live-deck.test.ts: `useLiveDeck` polls `repo.rev(id)` every 12 s
  while visible and open, calls `syncLiveDeck` on a new rev, pauses when hidden, skips while `locked`, and keeps the
  maker's selected alternative when the merged item gained others
- [X] T025 (Mounted in src/app/App.tsx beside the existing `useLiveDeck`, as `useDeckPoll`, only while the deck is the screen showing; `startPoll` is a plain function so it is tested with fake timers. The maker's selection is kept by `mergeDecks` in src/app/store.ts, which adds the server's new alternatives to an item changed here; a Keep here wins.) [US5] Implement the 12-second poll in src/app/live.ts (and mount it in src/app/components/Editor.tsx).
  Make T024 pass
- [X] T026 [P] [US5] Write failing tests in tests/unit/tools-alternatives.test.ts for `add_alternatives` (deck target):
  input validation (exactly one target, 1–3 items, `slide` on decks); each candidate through `writeSlide`; failures in
  `dropped` with the check's message; label set by code; the selected slide never changes; refusals as `ToolError`
  with a fix for >4 in all, cover / section / agenda, a missing target, all dropped; result shape per
  contracts/mcp-tools.md
- [X] T027 (Scope `page` with the contract's full input; doc targets are refused until Phase 3. Adds an optional `depth: fuller | spare` so a spare one is labelled "Spare". Issues drop a candidate, failed rule checks travel as warnings, as in `makeAlternatives()`. Candidates go through `guardedWrite`, now shared with create_slide and change_template.) [US5] Implement `add_alternatives` (deck part) in src/engine/tools/alternatives.ts, `trigger: 'agent'`,
  `by` = client name (data-model.md `Meta.by`, `Meta.trigger`). Register it in src/engine/tools/index.ts. Make T026
  pass
- [X] T028 [P] [US5] Write failing tests in tests/unit/tools-alternatives.test.ts for `choose_alternative` on decks:
  show / keep / dismiss run the same pure ops; `altId` required for show and dismiss; keep records "Kept: <label>";
  result `{ alternatives: {count, shown} | null, links.edit }`
- [X] T029 [US5] Implement `choose_alternative` (deck part) in src/engine/tools/alternatives.ts with the description
  "only when the user asked". Make T028 pass
- [X] T030 [P] [US5] Write failing tests in tests/unit/tools-decks.test.ts and tests/unit/tools-slides.test.ts:
  `get_deck` rows carry `alternatives: {count, shown, labels}`; `read_slide` lists each alternative with id, label,
  axis, why, by, slide; `update_slide` / `change_template` on a slide with alternatives say in `next` that only the
  shown one changed; `restore_version` reads both blob shapes
- [X] T031 (`restore_version` already read both shapes; the test confirms it. `change_template` also relabels the shown way for its new template.) [US5] Implement the reads and `next` text in src/engine/tools/decks.ts, src/engine/tools/slides.ts and
  src/engine/tools/versions.ts. Make T030 pass
- [X] T032 (The deck guide was at 2259 of 2260 tokens; the budget in tests/unit/budgets.test.ts goes to 2305 with a dated note.) [US5] Update the registry snapshot on purpose in tests/unit/tools-registry.test.ts for the two new tools;
  update the deck guide in src/engine/tools/guide-text.ts: "another version of slide X" → `add_alternatives`, never
  change the template directly (US5 scenario 4)
- [X] T033 (Group `alternatives`, cases v01 and v02; checks V1 and V2. Run with `--group=alternatives`.) [P] [US5] Add MCP eval cases "another version of slide X" to tests/mcp-eval/cases.json with a check in
  tests/mcp-eval/checks.ts that `add_alternatives` was called and the slide was not overwritten (SC-007)
- [X] T034 [US5] Write a failing Playwright test in tests/browser/live-deck.spec.ts (live.spec.ts is the agent-keys test): with the deck open, a server-side
  `add_alternatives` call makes the marker appear within 15 s and the selected slide is unchanged; then make it pass
- [X] T035 (9 December: unit 2356 pass; build passes; lint and 4 Playwright tests (print table, two Gantt, settings menu) fail the same way on a clean HEAD; live-deck.spec passes. `--group=alternatives --n=1`: V1 and V2 2/2, magic 2/2. A lone invalid candidate is refused with the check's reason and the deck is untouched.) [US5] Run all automated checks and `npm run eval:mcp -- --only=alternatives`; quickstart §4 by hand.
  **Stop for review.**

**Checkpoint**: Phase 2 shippable. Every agent edit, not only alternatives, now shows live in open decks.

---

## Phase 3: Docs (US2) and removing proposals

**Goal**: doc blocks get alternatives in place, stored in the doc's text; proposals and Occam's automatic doc
suggestions are gone, with stored proposals carried over.

**Independent test**: quickstart §3 and §6.

### 3a. The doc format

- [X] T036 (Pinned beyond the contract: a stray marker is raw and reported with its line; an opener with no id or no `shown` is raw; a nested pair is raw inside the outer group; an empty group parses and validate reports it.) [P] [US2] Write failing tests in tests/unit/docs-format.test.ts per contracts/doc-format.md: parse an
  `occam:alternatives {#id}` … `occam:end {#id}` group into an `alternatives` block (data-model.md Block
  `alternatives.id`, `.shown`, `.blocks`, `.others`) with ordinary inner blocks keeping their ids; round trip
  parse(serialize(doc)) = doc; malformed cases keep every block (opener without end, end without opener, bad JSON →
  `raw`); a nested opener is `raw`; `others` outside 1–3 is rejected by validate
- [X] T037 (Groups form in a second pass over the parsed blocks. `flatBlocks` in src/engine/docs/nest.ts lets `giveIds`, `outline` and `validateDoc` see inside groups. Until their own tasks: the editor carries a group whole in the figure atom (T045), `get_doc` previews its first block (T051), propose.ts writes its shown blocks (deleted in T056).) [US2] Implement the block in src/engine/docs/types.ts, parse.ts, serialize.ts and validate.ts. Make T036
  pass
- [X] T038 [P] [US2] Write failing tests in tests/unit/docs-render.test.ts and tests/unit/docs-versions.test.ts:
  `render` and `mountDoc` draw only the shown blocks and nothing for the markers; `docTree` hashes the opener with its
  others, so restoring an old version restores alternatives
- [X] T039 (`docTree` needed no change: a group is one blob holding its others, so restore brings them back; the test confirms it. render draws the shown blocks in place with the ids they would have outside.) [US2] Update src/engine/docs/render.ts, mount.ts and versions.ts. Make T038 pass
- [X] T040 [P] [US2] Write failing tests in tests/unit/alternatives.test.ts for doc ops and `selectShown(text)`: show
  moves the current blocks to `others` as Markdown and the chosen Markdown into the container (one edit); keep removes
  the markers; dismiss as on slides; deleting every shown block counts as dismiss; `selectShown` drops opener and end
  lines; `keepCheck` (moved) fills data-model.md `Meta.keeps`
- [X] T041 (`docShow`, `docKeep`, `docDismiss`, `settleGroups` (deleted shown blocks count as dismiss), `selectShown`, and `keepCheck(original, markdown)` in src/engine/alternatives.ts; proposals.ts wraps it until T056. `identify` and the agent's block ops still see a group as one block: T051.) [US2] Add doc ops, `selectShown` and the moved `keepCheck` to src/engine/alternatives.ts (and
  src/engine/docs/ops.ts where block ops live). Make T040 pass
- [X] T042 (The share tests live in tests/unit/api-workspaces.test.ts; the export test is tests/unit/doc-export.test.ts.) [P] [US2] Write failing tests in tests/unit/rest.test.ts and tests/unit/doc-service.test.ts: the doc share
  API and the Markdown export (src/app/doc-export.ts) send `selectShown` text, with no `occam:alternatives` fence
- [X] T043 [US2] Pass doc text through `selectShown` in api/_lib/share.ts and src/app/doc-export.ts. Make T042 pass

### 3b. The doc editor

- [X] T044 (Also: ↑ ↓ on a selected group step and keep it selected.) [P] [US2] Write failing tests in tests/unit/docs-alternatives-node.test.ts: the Tiptap container node
  (content `block+`, attrs shown + others) round-trips through the editor schema; typing, splitting and deleting
  inside change only the shown blocks; switching is one Undo step
- [X] T045 (Registered in editor/index.ts; the node is in the `block` group, so the schema needs no edit. Its content names every block but another group, so groups cannot nest. A group whose shown words are all deleted is dismissed in the same Undo step (appendTransaction). behaviour.ts: Enter in a quote inside a group is ProseMirror's, and syncSelection leaves a selected group alone.) [US2] Create src/app/components/docs/editor/alternatives.ts and register it in editor/index.ts and
  editor/schema.ts. Make T044 pass
- [X] T046 (Share link and Markdown export are covered by the unit tests of T042; "Alternatives from the block handle" moves to T049, which makes doc alternatives.) [P] [US2] Write failing Playwright tests in tests/browser/doc-alternatives.spec.ts (seeded doc, stubbed
  model): grey "k/N" margin chip and hairline ring; the same `AlternativesBar` floats bottom centre; ↑ ↓ swap in place
  with the rest of the page not moving; Keep and Dismiss as on slides; Alternatives from the block handle; Download →
  Markdown and share link show only the shown blocks
- [X] T047 (Decided: while typing, ↑ ↓ move the cursor; a press on the chip selects the group, and ↑ ↓ then switch ways, as on a slide. The bar floats at the window's foot, centred over the page. The chip is in the right margin from 1180px; below, the margin can be 32px, so it sits inside the group's top right.) [US2] Show the chip and ring, reuse `AlternativesBar` unchanged, wire ↑ ↓ for the focused block and add
  Alternatives to src/app/components/docs/BlockHandle.tsx, in src/app/components/docs/DocEditing.tsx and DocScreen.tsx.
  Make T046 pass

### 3c. Generating doc alternatives and "Ask Occam to fix"

- [X] T048 [P] [US2] Extend tests/unit/agent-alternatives.test.ts with doc mode: form switches prose ↔ figure kinds;
  spare keeps every figure, name and date and lists what it drops (FR-014); candidates validated with the doc checks
  and `keepCheck`
  (makeDocAlternatives tests: forms over the kinds not there, the router asked over those alone, text as a form from a figure, a way that drops a figure sent back once then dropped, doc-check failures dropped with the reason.)
- [X] T049 [US2] Add doc mode to `makeAlternatives()` in src/engine/agent/alternatives.ts. Make T048 pass
  (`makeDocAlternatives()` beside `makeAlternatives()`: Jev picks forms (≥0.15, ≤2), plus one spare way; the model writes markdown or a figure body (its card from src/engine/docs/card.ts, moved out of the tools); code checks it with the doc parser and validateDoc, and `keepCheck` over `factText` (figures' values, never their field names). `docAdd`, `docLabel`, `formOf` and `factText` in src/engine/alternatives.ts.)
- [X] T049a [US2] Add **Alternatives** to src/app/components/docs/BlockHandle.tsx (moved from T047), running doc-mode
  `makeAlternatives()` on the block and adding the group; a Playwright test in tests/browser/doc-alternatives.spec.ts with a
  stubbed model
  (Alternatives in the block handle's menu (not on headings or dividers), via useDocAlternatives: makeDocAlternatives, then `addAlternativesAt` wraps the block (or adds to its group) in one transaction, selected. The bar shows 'Finding alternatives…' meanwhile. ↑ ↓ moved into a high-priority AlternativeKeys extension: the gap cursor took ↓ past a group that ends its section.)
- [X] T049b [US2] A doc viewer reads only the shown way, as a deck viewer does: `selectShown` on the docs API's text and
  version blobs for the viewer role in api/_lib/docs.ts, with a test in tests/unit/api-workspaces.test.ts
  (The doc's text through `selectShown`, and groups' others emptied in version blobs, when the caller's role is viewer.)
- [X] T050 [P] [US5] Extend tests/unit/tools-alternatives.test.ts for doc targets of `add_alternatives` and
  `choose_alternative` (adjacent `blockIds` only, `markdown` or `figure` items) and tests/unit/doc-tools.test.ts for
  `get_doc` showing the `<!-- 3 ways: … -->` line
  (Doc targets in tools-alternatives.test.ts; group ops pinned in docs-ops.test.ts.)
- [X] T051 [US5] Implement the doc parts in src/engine/tools/alternatives.ts and the `get_doc` line in
  src/engine/tools/docs.ts. Make T050 pass
  (Doc parts in src/engine/tools/doc-alternatives.ts. `identify()` and the block ops now see a group's shown blocks: after a block in a group lands inside it, after the group's id after it; move and delete take a group's id; the only shown block moves only with its group. Deep maps (links, recalculate) and the checks read shown blocks. get_doc's markdown leaves the alternatives out and marks a group `<!-- {#id} N ways: … -->` (the id added on purpose, contract updated); its block rows carry `group`.)
- [X] T052 [P] [US2] Write failing tests in tests/unit/doc-agent.test.ts: mode `fix` gets the normal write tools plus
  `add_alternatives`; the prompt says to write directly and use alternatives only when the fix rewrites the maker's own
  words (FR-020); `PROPOSE_ONLY` / `PROPOSE_TOOLS` are gone
  (doc-agent.test.ts: a fix turn offers the write tools and add_alternatives, never propose_block.)
- [X] T053 [US2] Replace mode `propose` with `fix` in src/engine/agent/doc-agent.ts and rewire "Ask Occam to fix" in
  src/app/components/docs/useDocChecks.ts. Make T052 pass
  (Mode `fix`; in-app add_alternatives and choose_alternative join the doc agent's tools. Ask Occam to fix writes directly; the panel keeps the fixed row with Undo (restore_doc_version to the version before the fix) until it is undone or another doc opens. The guide's propose_block line and check_doc's next now point at add_alternatives (T057 still removes the tool).)

### 3d. Carry proposals over, then delete them

- [X] T054 [P] [US2] Write failing tests in tests/unit/carry-proposals.test.ts against the fake db
  (tests/unit/fake-db.ts): each stored proposal becomes an `alternatives` group with the original shown and the
  proposal as `others[0]`; each doc saved once with label "Proposals carried over"; running twice changes nothing
  (SC-010)
  (tests/unit/carry-proposals.test.ts: the port runs over the fake db's docs and versions, with proposals kept beside them, since the fake loses the column in T056. Also: a figure that drops words carries as figure + original, as approving it did; two proposals on one block join one group; stale ids are skipped and cleared; a doc saved meanwhile is left for the next run.)
- [X] T055 [US2] Write the one-off carry-over script in scripts/carry-proposals.ts (research.md R8). Make T054 pass
  (scripts/carry-proposals.ts, `npm run db:carry-proposals`: pure `carryDoc` + `carryAll(port)`; the SQL port saves the text and empties `proposals` in one conditional update. Reuses `runOf` and the new `freeGroupId` from src/engine/tools/doc-alternatives.ts.)
- [X] T056 [US2] Delete proposal code outright, no shims: src/engine/tools/doc-proposals.ts, src/engine/docs/proposals.ts,
  src/engine/agent/propose.ts, src/app/components/docs/ProposalBar.tsx, proposal-preview.ts, useDocProposals.ts,
  occamCache.ts, suggestionMarks.ts, editor/proposal.ts, `docBlockSuggestionsEnabled` in src/app/features.ts, the
  `docProposal*` methods in api/_lib/db.ts, db-docs.ts, docs.ts, deck-service.ts, rest routes, and the proposal props in
  CheckList.tsx and DocChecks.tsx. Delete their tests (tests/unit/propose.test.ts, docs-proposals.test.ts,
  doc-proposals-hook.test.ts, docs-proposal-plugin.test.ts, tests/browser/doc-suggestions.spec.ts,
  doc-suggestions-flag.spec.ts) and tests/agent-harness/doc-suggestions.ts
  (Also gone: src/app/features.ts and its test (the flag was its only content), the env example line, the checks panel's Suggestions list, and the harness README section. The checks-only state (`badgeFor`, `countText`, running checkDoc) moved into useDocChecks.ts.)
- [X] T057 [US5] Remove `propose_block`: update tests/unit/tools-registry.test.ts snapshot on purpose; replace the line
  in src/engine/tools/guide-text.ts with "propose_block is gone; use add_alternatives to offer alternatives to a
  block" and add the same to the change notes the guide carries (FR-021)
  (The exact sentence is in the MCP server instructions as "Changed: …", which every client sees; the doc guide's alternatives line says "(propose_block is gone)", since the whole sentence put the guide over its 1,250-token budget.)
- [X] T058 Run all automated checks; quickstart §3 and §6 (script on a copy of the database). Leave the `proposals`
  column for the next deploy and note it in docs/temp/. **Stop for review.**
  (Build, unit tests (2,390) and browser tests pass except roadmap-gantt ×2 ("No Dec tick") and settings-menu emphasis, which fail the same way on 248b002. Lint: the same 12 old problems. Dry run on the .env database: 0 proposals. Note in docs/temp/003-proposals-column.md.)

**Checkpoint**: Phase 3 shippable. Docs have alternatives; proposals are gone.

---

## Phase 4: Close calls (US4)

**Goal**: on a close call for a new chat slide, the top pick is written and the runner-up joins as alternative 2 after
the reply.

**Independent test**: quickstart §5.

- [x] T059 [P] [US4] Write failing tests in tests/unit/agent.test.ts: after `create_slide` on a new, classified (not
  named) slide with p1 − p2 ≤ Δ and p2 ≥ 0.25, the runner-up is generated after the reply as `trigger: 'close_call'`
  and saved as an ordinary save; not when the maker named the template, one template clearly wins, or the turn made
  several slides; at most once per turn; Undo still undoes the turn's slide
- [x] T060 [US4] Add `CLOSE_DELTA` beside `P_ACT` in src/engine/agent/pre.ts and the background runner-up in
  src/engine/agent/agent.ts (via `makeAlternatives` with the given probabilities). Replace line 54 of
  src/engine/agent/agent-prompt.ts. Make T059 pass
- [x] T061 [P] [US4] Write failing tests in tests/unit/tools-core.test.ts (or the `suggest_template` test) that the
  result carries `close: {template, p}` within Δ; add the deck guide line in src/engine/tools/guide-text.ts; implement
  in src/engine/tools/choice.ts (FR-017)
- [x] T062 [US4] Write docs/temp/close-calls.mjs to compute the fire rate over tests/agent-harness/requests.json; set
  `CLOSE_DELTA` so 10–15% of new-slide turns fire and 0% of named-template ones (SC-006). **Stop for review.**

---

## Phase 5: Richer default (US6, Part 2)

**Goal**: where the content calls for a template option, agent-made slides use it in at least half of their runs
(SC-009), with suggestions and checks that name a missing option (FR-024).

**Independent test**: quickstart §8.

- [x] T063 [US6] Write docs/temp/capability-use.mjs: per-template use of each capability (notes, marks, logos, icons,
  side diagram, cell notes, status labels) on the agent's slides against src/engine/starters/starters.json; record the
  "before" table in docs/temp/. (The agent's slides come from the MCP eval, tests/mcp-eval, run with `--occam --no-judge
  --n=2` on the 23 non-routing cases: Claude Code on Sonnet, the owner's subscription. The September
  tests/agent-harness/results.json predates the capability cards and another model, so it is not the baseline. The
  script counts use where the content calls for an option, from a fit map written from the requests before any run was
  read, and the per-template rate against the gallery. Each option's detector trips on its own capability sample.
  Amended after the first runs: f01's "Scale payback is inflated" fits a side note as well as a cell note, as the card
  allows; it is counted under side notes. Before, run 2026-12-09-p5-before, 45 slides from 46 runs: marks 9/10, icons
  0/10, cell notes 1/2, status labels 2/2, bullets in cells 0/2, side notes 7/11; table in
  docs/temp/capability-use-before.md.)
- [x] T063a [US6] Make the MCP eval measure Occam's slides: `--occam` denies Claude Code's own Artifact tool (it makes
  HTML slides) and opens each request with "Make this in Occam (the smartchart connector)."; the limit check reads the
  subscription's "5-hour limit" message, so cut-off runs are retried, not scored (tests/mcp-eval/claude.ts, eval.ts,
  README, tests/unit/mcp-eval). Routing is not measured with the flag.
- [x] T064 [US6] Write failing assertions in tests/unit/agent-prompt.test.ts and tests/unit/capabilities.test.ts for the
  guidance the biggest gaps need, then close them in src/engine/slides/capabilities.ts, the template section of
  `agentSystem` (src/engine/agent/agent-prompt.ts), the `exampleFor` picks and the MCP deck guide. (Icons: the "Options
  against criteria" shape and the Icons entry name an icon on each criterion, row or header icons by which way the
  criteria run, sizing left to code; start plain says "marks and an icon on each criterion". Cell notes: also why a
  value is missing. Bullets in a cell: two or more points, never joined by semicolons (p01 wrote "Branch network; loans
  bundled…"). The consulting table example already shows row icons and cell notes, so `exampleFor` is unchanged. Left
  alone: n01 is a line chart with two things to explain, and notes are 3 or none (R10), so the reasons went to the
  takeaway rather than an invented third note; t04 showed the size trade-off in cell notes or the title.)
- [x] T064a [US6] FR-024, test first: S6 in src/engine/agent/soft.ts (a table mostly scored in marks, at most 6
  criteria on either side, no icons or logos: suggest an icon on each criterion, naming both row and header icons);
  J3 in src/engine/agent/checks.ts asks whether a consulting table's criteria are MECE (J8 stays on cards, steps and
  notes); the check_slide description says so. Tests in tests/unit/soft.test.ts and tests/unit/checks.test.ts; the
  gallery still draws no suggestion.
- [x] T065 [US6] For any capability that renders wrong when used: add a fixture to the review page or lint fixture
  first, then fix it in the slide engine (render / CSS / fitters), never per deck (FR-023)
  (Done 2026-12-09, two engine fixes found in the after-run, each with a failing test first:
  1. L5 growth (render.ts growTable) left the extra height to the browser, which shares it in proportion to row
     height, so a row with a cell note grew twice as much (t01: 185px against 92). It now sets the table's height,
     reads the height the slide's column gave it, and shares that equally among body rows. It runs after icons are
     drawn, and drawTargets after it. Test in tests/browser/lints.spec.ts. table-notes re-locked in example-lines.json:
     its tall rows take an equal share now.
  2. The table budget (schema.ts) priced a note under a mark at 1.5 rows; it draws 97–114px, about 2.2. t02 passed
     and drew its takeaway 17px into the bottom margin, which the server's estimated fit cannot see. A note stacked
     under a mark now costs 2.25. A note in a verdict column (every cell a mark with its reason, drawn on one line)
     stays at 1.5. `verdictColumns` in slides/marks.ts is shared by the renderer and the validator. Test in
     tests/unit/table-cells.test.ts.)
- [x] T066 [US6] Re-run the MCP eval with the same flags and cases as T063, then capability-use.mjs; confirm SC-009
  (each fitting option used in ≥ 50% of its runs) and no rise in failed checks; review changed slides at full size in
  both styles and themes; log in docs/temp/apple-bar-review.md. **Stop for review.**
  (Run 2026-12-09-p5-after, 44 slides from 46 runs, docs/temp/capability-use-after.md. Before → after: marks 9/10 →
  8/10; icons 0/10 → 7/10; cell notes 1/2 → 2/2; status labels 2/2 → 2/2; side notes 7/11 → 6/12 (50%); bullets in
  cells 0/2 → 0/2. SC-009 was not met for bullets in cells; the owner dropped bullets from p01's fit after T066a
  (spec clarifications, Phase 5), so every option a case calls for now passes. Before that change: p01 still joined two points with a
  semicolon in one run and split them into columns in the other. Failed code checks other than the process checks
  P3/P6: 12 → 11 (F1 3 → 2, S1 5 → 5, S2 2 → 0, S4 2 → 3, R1 0 → 1, the t02 overflow fixed in T065). s01 fails as
  before (a chart where a table is expected). Reviewed at full size: the eval's table slides on ink, and the 13 table
  starters on paper in both styles, 0 issues.)

- [x] T066a [US6] FR-024, test first (owner, 2026-12-09: "Add suggestion S7"): S7 in src/engine/agent/soft.ts, a table
  cell after the first that joins 2–3 points of at most 50 characters with semicolons, in a table of at most 4
  columns with no bullets in that cell, suggests bullets in the cell and names its path. Test in
  tests/unit/soft.test.ts; the gallery still draws no suggestion. p01 rerun (2026-12-09-p5-s7, 2 runs): run 1 got S7
  back on its write and left "Branches; loans bundled with accounts" as it was, without telling the user; run 2 chose
  cards with bullets per bank. Bullets in cells stays 0/2.
---

## Final phase: Polish

- [x] T067 [P] Run the agent harness for SC-003 (≥ 80% of generated alternatives pass, ≥ 90% of form ones differ in
  template or kind) and SC-008 (nothing invented); record results in docs/temp/
  (Run 2026-12-09, tests/agent-harness/alternatives.mjs, 33 content starters on dev-noquota; docs/temp/alternatives-T067.md.
  SC-003 not met by one way: 66/84 generated ways added (79%). 10 of the 18 drops broke a character limit after
  shortening and repair; why the shortening fails is not yet known. Form ways in another template 37/37. SC-008 not met on 2 of 66: summary → Chart took a
  margin series from the chart template's example; cards-value → Chart drew 30–40% as 35. Two more derive figures
  (totals, ✗/✓ counts) for the owner to rule on. SC-001 met: p90 13 s, none over 30 s. Doc ways not measured.
  Follow-up: `newFigures` in src/engine/alternatives.ts now checks slide ways in makeAlternatives and in MCP
  add_alternatives. Tests are in tests/unit/alternatives.test.ts, agent-alternatives.test.ts and
  tools-alternatives.test.ts. Replayed on this run, it catches both inventions and the chart-mix totals, and flags
  nothing else. Shortening fixed in shorten.ts: the text is marked as data, and the model aims a tenth under the
  limit. Rerun: on the 20 slides both runs finished (credits ran out after 20 of 33), ways added went from 75% to 80%.
  The check now also names a link the original lacks and a small whole number in the data, missed in the rerun.
  Owner: a way may show a total or a part's share of it when code recomputes it from the original's figures in the same
  table or chart (src/engine/derived-figures.ts). Nothing else is worked out. Owner, 2026-12-09: no full rerun on Haiku; the in-app
  model is a quick-test path, and alternatives that matter come over MCP from a strong model, which the same checks guard.)
- [x] T068 [P] Run `/speckit-analyze` and the architecture-validator on the changed files; fix findings
  (2026-12-09. Analyze: no critical findings; every FR and SC maps to a task; T069 lacked its precondition, now added.
  Architecture: no high or medium findings. Fixed: `settleGroups` deleted with its test, since the editor turns an
  emptied group into Dismiss itself; nine exports used only in their own file un-exported. Left as written: the
  duplicate `editLink` and `state`/`docState` helpers, the two `MadeAlternatives` type names, and the shared repair loop in
  agent/alternatives.ts (all cosmetic). `runOf` and `freeGroupId` stayed exported while scripts/carry-proposals.ts existed;
  un-exported with T069.)
- [X] T070 [US1] Make the slide's Alternatives entry an icon button in the deck bar's panel group (contracts/ui.md,
  Entry points): `Toggle` without a pressed state in src/app/components/Toggle.tsx, used in
  src/app/components/Bar.tsx; the A key in src/app/components/Editor.tsx. Test first in
  tests/browser/alternatives.spec.ts.
  (2026-12-09. Test written first and failing; now passes, with the A key covered by the nothing-passes test. Measured
  in the app at 1440×900: 32×32, after the agent and before Comments, no pressed state, tooltip "Alternatives (A)".)
- [X] T069 Drop the `docs.proposals` column in the deploy after Phase 3 is live (migration in api/_lib/db.ts)
  Precondition: `npm run db:carry-proposals` has run against production. Then replace the `add column proposals`
  line with `drop column if exists proposals`, and delete scripts/carry-proposals.ts with its test. (2026-12-10. #12 deployed to production as 936813d; the carry-over's dry run against
  production's database, run before and after the deploy, found 0 proposals, so there was nothing to apply. The migration
  now drops the column; the script, its test and its npm script are gone, and `runOf` and `freeGroupId` are private again.)

---

## Dependencies

- **1a (T001–T008)** blocks everything else.
- **1b (US3)** and **1c (US1 UI)** can run side by side after 1a; **1d** needs 1c's state wiring (T017) for the button.
- **Phase 2** needs Phase 1. **Phase 3** needs Phase 1 (engine ops, `AlternativesBar`) and Phase 2 for the MCP doc
  parts (T050–T051, T057).
- **Phase 4** needs `makeAlternatives()` (T019). **Phase 5** is independent of 2–4 but runs last so its harness run sees the
  final prompt.
- Inside each pair, the test task comes first and must fail before its implementation starts.

## Parallel examples

- Phase 1a: T001, T003, T005, T007 (four test files) together; then T002, T004, T006, T008.
- Phase 1b/1c: T009, T011, T013, T014 together once 1a is done.
- Phase 3a: T036, T038, T040, T042 together.

## Implementation strategy

- **MVP**: Phase 1 (US1 + US3). Stop there for the owner to look, as agreed.
- Then one phase at a time, stopping at each phase end. Each phase leaves the app shippable.
