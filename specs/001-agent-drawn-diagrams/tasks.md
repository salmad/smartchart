---
description: "Task list for agent-drawn diagrams"
---

# Tasks: Agent-drawn diagrams

**Input**: Design documents from `specs/001-agent-drawn-diagrams/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Required. The constitution (VII) makes behaviour changes test-first: each test task is written and seen
failing before its implementation task.

**Organization**: Grouped by user story so each can be built and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1–US5 from spec.md

---

## Phase 1: Setup

- [X] T001 Measure the frames on `/src/dev/review.html?only=<i>&full=1` (consulting and pitch): the full body under a caption and the table's side column, in slide px; record them as `DIAGRAM_FRAMES: Record<Style, { full; side }>` and `DIAGRAM_EM: Record<Style, { title; line; label }>` (consulting 24/20/20, pitch 28/22/22 unless the page reads otherwise) in `src/engine/components/diagram-frames.ts`
- [X] T002 [P] Write `tests/fixtures/diagrams.ts`: `LAYERS`, `LANES`, `TREE`, `ENGINE` mapped from `docs/superpowers/specs/2026-12-03-diagrams-examples.md` to the vocabulary in [contracts/diagram-vocabulary.md](./contracts/diagram-vocabulary.md), drawn at `DIAGRAM_FRAMES.consulting.full`; `ENGINE` keeps its dashed link crossing the group frame

---

## Phase 2: Foundational (blocks every story)

**Purpose**: the safe parser, the geometry and checks, the template and renderer. Covers data-model.md `Diagram.svg`.

- [X] T003 [P] Tests in `tests/unit/diagram-svg.test.ts`: vocabulary round-trips; refusals for `script`, `onload`, `style`, `fill`, `foreignObject`, unknown class, `C` path command, `rotate` transform, `</svg>` smuggled in text; malformed inputs (`''`, `<g>`, `<rect x=1/>`, `a < b`, `<g></rect>`) are errors and never throw; `&lt;10% &quot;core&quot;` decodes and re-escapes
- [X] T004 Implement `parseDiagram(svg): { nodes; errors }`, `serializeDiagram(nodes)`, `diagramTexts(nodes)`, `DIAGRAM_CLASSES` in `src/engine/components/diagram-svg.ts` (hand-written tokenizer; five XML entities only; error wording from contracts/diagram-vocabulary.md) until T003 passes
- [X] T005 [P] Tests in `tests/unit/diagram-geometry.test.ts`: `LAYERS`, `LANES`, `TREE` give no reports; `ENGINE` reports `link … crosses group 'Underwriting engine'`; overlap, frame-edge, out-of-frame (LAYERS in the side frame), missing legend, estimated text overflow and density each produce the message in [contracts/check-messages.md](./contracts/check-messages.md)
- [X] T006 Implement `readGeometry(nodes, em)`, `diagramChecks(geometry, frame)`, `DIAGRAM_LIMITS = { boxes: 12, links: 8, tones: 3 }`, `AVG_CHAR = 0.55` in `src/engine/components/diagram-geometry.ts` per data-model.md (Part, Link, Label; the 4 px touch rule) until T005 passes
- [X] T007 [P] Tests in `tests/unit/diagram-schema.test.ts`: a `diagram` slide validates; bad SVG is an error at `diagram.svg`; geometry problems are warnings prefixed `diagram: `; `upgrade()` drops `flow`/`flowSide`; `PICKING_GUIDE` routes "architecture … workflow … driver tree" to `diagram`
- [X] T008 Add `Diagram { svg }`, `TemplateId 'diagram'`, `Slide.diagram`, `Slide.diagramSide` in `src/engine/types.ts`; `DIAGRAM` field, `MENU.diagram` (summary "A diagram: boxes, groups and the links between them.", fields diagram/caption/takeaway/source/footnote, variant `full`), `checkRules` case `diagram`, `PICKING_GUIDE` entry (image line drops "a diagram"), `upgrade()` drop of flow fields in `src/engine/slides/schema.ts`; `frameOf(s, style)` in `diagram-frames.ts`; `EditBar.tsx` name "Diagram"; `AddSlide.tsx` group `plan`; until T007 passes
- [X] T009 [P] Tests in `tests/unit/diagram-render.test.ts`: `diagramHTML` sets the slot `viewBox`, injects a `dg-head` marker with a per-diagram id, gives editable texts `data-path="diagram.text[i]"`, never outputs `<script>`
- [X] T010 Implement `diagramHTML(d, path, frame)` in `src/engine/components/diagram.ts`; `BODY.diagram` in `src/engine/slides/render.ts`; the Diagram section in `src/engine/components/components.css` (tokens only: `--surface --bg --line --line-2 --focus --on-focus --heat-1..3 --on-heat-2..3 --fg-2 --muted`; per-style text sizes equal to `DIAGRAM_EM`); until T009 passes

**Checkpoint**: a diagram slide validates, renders and reports problems.

**Notes from the build (2026-12-03)**:
- T001: frames are measured without a caption or takeaway (consulting 1664×641, pitch 1664×559; side column 525 wide);
  `DIAGRAM_FRAMES` also records what a caption (76 / 81) and a takeaway (103 / 115) take, and `frameOf` subtracts
  them, so the diagram is always drawn 1:1 and its text keeps `DIAGRAM_EM`.
- T007/T008: the `upgrade()` drop of `flow`/`flowSide` moves to US5 (T023/T024): the gallery's `table-flow` slides
  still use the flow until T025 redraws them.
- T010: classes are prefixed `dg-` on output, because slide CSS already styles `.title`, `.label`, `.legend`, `.group`.
  Markers are written onto each link by the renderer (an id per diagram); texts carry `data-path` but not yet
  `data-kind`, so the editor does not try to edit SVG text before US3.
- Links may cross a group's frame only where they start or end (the ENGINE flaw); lanes are never obstacles.

---

## Phase 3: User Story 1 - Board-ready diagram slide (P1) 🎯 MVP

**Goal**: the reference credit architecture as a check-clean slide in both styles and themes.
**Independent test**: quickstart.md "Through the agent" step 1.

- [X] T011 [P] [US1] Browser tests in `tests/browser/diagrams.spec.ts`: a LAYERS slide on the review page has no fit issues in consulting/pitch × ink/paper; lengthening one box title by 20 characters reports `text runs`; computed font sizes equal `DIAGRAM_EM`
- [X] T012 [US1] Implement `diagramIssuesAt(root)` (text vs its rect via `getBBox`, labels vs rects, links and labels) in `src/engine/slides/lints.ts` and call it from `fitIssuesAt`; replace the `.flow`/`.fl-box` selectors there; until T011 passes
- [X] T013 [US1] Write `DIAGRAM_GUIDE` in `src/engine/tools/guide-text.ts` built from `DIAGRAM_FRAMES`, `DIAGRAM_EM`, `DIAGRAM_CLASSES`, `DIAGRAM_LIMITS` (drawing rules, patterns, colour, refusals) and include it in the consulting and pitch guides and `src/engine/agent/prompt-sections.ts`; test in `tests/unit/agent-prompt.test.ts` that every class and every refused attribute is named and `budgets.test.ts` stays green
- [X] T014 [US1] Gallery starter `diagram-layers` (group `plan`, both styles) in `src/engine/starters/starters.json`: how Occam turns a request into a slide, two tones and a legend; check at full size in both styles and themes

**Checkpoint**: MVP: one diagram type end to end.

**Notes from the build (2026-12-03)**:
- T011 runs on the lint fixture (`/src/dev/fixture.html`, `window.lint`), since the review page shows starters only; it
  also checks the frame is drawn 1:1 (`frameOf`) and that arrowheads take the link colour.
- T012 keeps the `.flow`/`.fl-box` selectors until T026 deletes the flow; diagram text is measured with `getBBox`
  in frame units and runs the same `textChecks` wording as the server.
- T013: `get_guide` is at its token budget (2238/2260, doc 1249/1250), so `DIAGRAM_GUIDE`
  (`components/diagram-guide.ts`) rides on the diagram card's rules (get_template, and the in-app agent's card);
  the deck guides carry a one-line pointer. The doc figure card takes it in T022.
- Found while wiring T014: `autofix` curled the SVG's attribute quotes on every agent write; it now leaves `svg` as
  written (test in diagram-schema.test.ts).
- `data-path="diagram.text[i]"` on texts moves to US3 (T020): the editor makes every `[data-path]` editable and
  render-paths requires each to resolve, which `getAt` cannot do until T020.

---

## Phase 4: User Story 2 - Workflows, trees, processes in a frame (P1)

**Independent test**: each of the three starters is check-clean at full size.

- [X] T015 [P] [US2] Starter `diagram-lanes` (group `plan`): analyst drafts, Occam checks (`tone-focus`), partner reviews, analyst fixes, partner approves
- [X] T016 [P] [US2] Starter `diagram-tree` (group `change`): gross profit per seat = price × seats − AI cost per seat, one focus leaf, one annotation
- [X] T017 [P] [US2] Starter `diagram-engine` (group `case`): files and links → group "Occam" (read, draft, check) → deck; a dashed "Comments refine the next draft" link routed clean
- [X] T018 [US2] `CAPABILITIES.diagram` (Layers, Lanes, Tree, Process in a frame: use, avoid, small sample) in `src/engine/slides/capabilities.ts`; tune `AVG_CHAR` and `DIAGRAM_LIMITS` if a clean starter trips them or the estimate differs from `getBBox` by more than 10%

**Notes from the build (2026-12-03, US2)**:
- The tree's leaves: Seats × Price per seat, and Slides made × Cost per slide (focus), so no box repeats; the
  annotation is "Falls as checks move to code".
- The engine's return link ends on the Occam group's frame below Draft (the guide's rule: from outside, end on the
  frame), so it crosses no frame. One tone only (the group), so no legend.
- Pitch titles are topics of 1–3 words ("One review", "Margin, by driver", "Files to deck"); the claim is the subtitle.
- Operators (`op`) now draw at the title size in `--fg-2`: at the label size in `--muted` they were near invisible.
  The estimate sizes them the same way.
- T018: measured on the four starters (100 texts), getBBox width / (chars × size) has median 0.526 (min 0.40, max
  0.68 on short capitalised words such as "Occam"), so `AVG_CHAR = 0.55` stays: about 4.5% generous. No starter
  trips `DIAGRAM_LIMITS`.

---

## Phase 5: User Story 3 - Fix a label without redrawing (P2)

- [X] T019 [P] [US3] Tests in `tests/unit/diagram-edit.test.ts`: `setDiagramText` changes one text and no geometry; out of range → `null`; `applyPatch(slide, { 'diagram.text[0]': 'New' })` writes through and `getAt` reads it; a longer label is applied and its overflow reported
- [X] T020 [US3] Implement `setDiagramText(svg, index, text)` in `diagram-svg.ts`; `applyPatch` in `src/engine/agent/patch.ts` and `getAt` in `src/engine/slides/edit.ts` handle `diagram.text[i]`; until T019 passes


**Notes from the build (2026-12-03, US3)**:
- `….text[i]` works on any diagram value (an object with a string `svg`), not only `diagram`, so a doc figure (T022)
  and a side diagram (T024) take it with no more code. A text is changed, never removed (`null` is refused: take a
  part out by redrawing); an index past the end gets the list wording ("the diagram has N texts (0–N-1)").
- `setDiagramText` replaces the text's children: no starter has a tspan in an editable text.
- Rendered texts carry `data-path="<path>.text[i]"` and `data-kind="esc"`; operators do not.
- In place: no browser edits SVG `<text>` (checked in Chromium), so a click opens an HTML field laid over the text in
  its font, size and colour (`src/app/edit/diagramText.ts`); it carries the data-path while open, so EditSurface's
  typing, paste and leave handlers run unchanged. Browser test: `tests/browser/diagram-edit.spec.ts`.
- The browser fit check now points at the text it is about (`textIssues`), so edit mode marks the overflowing label;
  server warnings keep the `diagram: ` prefix of the contract and name the box by its text.

---

## Phase 6: User Story 4 - Diagrams in docs (P2)

- [X] T021 [P] [US4] Tests in `tests/unit/docs-diagram.test.ts` (a doc diagram figure parses, validates, renders, refuses notes) and in `tests/browser/diagrams.spec.ts` (at 600 px the doc diagram scales, no sideways scroll)
- [X] T022 [US4] `FIGURE_KINDS` gains `diagram` in `src/engine/docs/types.ts`; `component()` case in `src/engine/docs/figure.ts` (frame `DIAGRAM_FRAMES.consulting.full`); width scaling in `src/engine/docs/mount.ts`; `diagramIssuesAt` on doc figure canvases; doc guide names the kind and includes `DIAGRAM_GUIDE`; doc block starter `diagram`; until T021 passes


**Notes from the build (2026-12-03, US4)**:
- The doc has its own frame, not `DIAGRAM_FRAMES.consulting.full` (owner's call): at 1664 wide and slide sizes, the
  720px measure would draw box titles near 10px against the doc's 17/15/13. `DIAGRAM_DOC` is 1440 wide (the canvas at
  the measure, DOC_SCALE 0.5) and up to 800 high, text 34/30/26, so a doc diagram reads at the doc's sizes and scales
  down on a narrower column. A slide diagram does not paste into a doc unchanged.
- The figure takes only the height drawn (`docDiagramFrame` in docs/figure.ts); the checks use the full 800.
- `Limits.diagram` carries a host's frame and sizes (`DOC_LIMITS` sets `DIAGRAM_DOC`); a card rule can be for one host
  (`host: "slide" | "doc"`), so the doc card shows the doc frame and the deck card the slide frames. Doc cards drop
  `notes`/`notesTitle` for a diagram.
- `widthOf('diagram')` is the frame's width at every column, so mount.ts scales it like any figure with no change.
- Measured text on doc canvases: the dev docs page lists `diagramIssuesAt`; the figure editor draws the diagram in a
  hidden host and swaps the estimated text messages for measured ones (`figureCheck.ts`).
- `DIAGRAM_GUIDE` rides on the doc card (via MENU.diagram's rules); the doc guide only names the kind (budget 1250).
- Doc suggestions (`propose.ts`) leave diagrams out of their catalogue: the guide would ride on every suggestion call.

---

## Phase 7: User Story 5 - A diagram beside a table; the flow removed (P3)

- [X] T023 [P] [US5] Tests in `tests/unit/diagram-schema.test.ts`: a table takes `diagram` + `diagramSide`; notes and a diagram together are an error; `diagramSide` without a diagram is an error; a side diagram renders in the split
- [X] T024 [US5] Table fields `diagram`/`diagramSide` replace `flow`/`flowSide`; `sideVariant`, `checkSide` and `side()` in render.ts read `diagram`; `.split` selectors in `components.css` read `.diagram`; `componentFields` refuses them in doc tables; until T023 passes
- [X] T025 [US5] Redraw the `table-flow` starters (both styles) as side diagrams saying the same thing; label "Table with a diagram"; keep the id
- [X] T026 [US5] Delete `src/engine/components/flow.ts`, `tests/unit/flow.test.ts`, the Flow CSS section, `FLOW`, `FLOW_SIDE`, `FLOW_TEXT`, `FLOW_LINE`, `FLOW_BUDGET`, `checkFlow`, `validateFlow`, the flow types and the flow rule in `edit.ts`; `npm run build` clean

Notes from the build (Phase 7):

- The tests landed in `tests/unit/side-slot.test.ts` (the side column's file) rather than diagram-schema.test.ts: split
  render at the side frame, notes + diagram, `diagramSide` alone, the heading warning, `diagram.svg` errors and side
  frame warnings, `diagram.text[i]` edits, and `upgrade()` dropping a saved `flow`/`flowSide` (moved here from T007).
- Both flow starters were redrawn: `table-flow` ("Table with a diagram") and `heat-grid` (diagram on the left). The
  heat grid's three small 5×5 grids have no equivalent in the vocabulary: the inputs are now plain boxes.
- The table card is at its token budget, so it carries one side-frame rule per style and points to `get_template
  diagram` for how to draw; it does not carry `DIAGRAM_GUIDE`. The capability sample is notes only.
- Open: the in-app agent (agent.ts) gets only the slide's own card and has no get_template, so for a side diagram it
  sees the frame but not the drawing rules.
- Stress slides 31/32 draw a side diagram that fills its frame (`sideDiagram` in tests/fixtures/stress.ts).

---

## Phase 8: Polish and cross-cutting

- [X] T027 Update `docs/product/FUTURE.md`: close item 33; add what diagrams leave out (dragging, a diagram beside a chart, curves)
- [X] T028 Review every new and changed starter at full size (consulting/pitch × ink/paper) and fix until no fit issues or lints
- [X] T029 `npm run build && npm run lint && npm test && npm run test:browser` all pass
- [X] T030 Run quickstart.md "Through the agent" steps 1–5 over MCP and report with screenshots; offer the routing evaluation (`tests/agent-harness`, needs live models) rather than running it unasked

---

## Dependencies and execution order

- Phase 1 → Phase 2 → US1 (MVP). US2, US3, US4 depend only on Phase 2 and can go in any order after US1's
  `diagramIssuesAt` (T012) and guide (T013). US5 depends on Phase 2; T026 (deleting the flow) runs last in US5,
  after T025 has moved the starters off it. Polish runs after all stories.
- Within each phase, a test task comes before the task that makes it pass.

## Parallel opportunities

- T002 with T001's measuring; T003, T005, T007, T009 can be written together once T001–T002 exist.
- T015, T016, T017 (different starters, though one JSON file: merge carefully, or do them in sequence).
- T019 and T021 test files in parallel.

## Implementation strategy

MVP first: Phases 1–3 give one board-ready diagram type end to end; stop and show the owner at that checkpoint.
Then US2 (breadth), US3 and US4 (editing, docs), US5 (replace the flow). Executed inline by the session model,
stopping at each phase boundary for the owner.

Notes from the build (Phase 8):

- The owner preferred the old flow's look beside a table. Added to the shared vocabulary (engine, so agent diagrams get
  it): `link step` (a chevron in the gap, no line), `box chip`, `tone-outline`, `label caps`; arrowheads made quieter.
  A diagram joined only by steps needs no legend for its tones. Both side starters redrawn in that look.
- Kickers were not added to the full-width diagram starters: the shape lock forbids it, and a slide without one takes
  its deck's section name.
- T029: build and unit tests pass. Lint's 11 errors predate this work (untracked `.agents/`, scripts, one spec). Browser:
  doc-edit:56, roadmap-gantt:208 and :245, settings-menu:86 fail on the committed code too; three others fail only
  under full-suite load. Look-lock baselines recorded locally (`docs/temp/look/`, `LOOK=write`).
- T030 ran against the local dev server's `/mcp/v1` with an eval account key (the session's MCP points at production,
  which has no diagrams yet). 1: applied, check_slide clean. 2: refused naming `style`, `<script>`. 3: applied, one
  text-fit warning, the rest of the SVG byte-identical. 4: block applied; no sideways scroll at 600px. 5: presentation
  and presenter view themed. Doc HTML export from `npm run dev` carries no styles at all (dev injects CSS as `<style>`,
  export copies `<link>`s): a dev-only gap for every doc; with the built stylesheet linked the diagram is themed.
  Screenshots in `docs/temp/diagrams/t030/`. Share links turned off afterwards.

