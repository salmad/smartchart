# Implementation Plan: Tables, pivots and linked figures

**Branch**: `002-tables-pivots` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-tables-pivots/spec.md`

## Summary

Everything is a table. The roadmap becomes the table: built-in columns (status, assignee, start, due, sprint, sub-rows)
are switched on or off per table, fields are added and edited from the header, and new field types (URL, email, checkbox,
number formats) and presets (Blank, Roadmap, Investor CRM) arrive. Views follow the table's columns (the Gantt draws from
the built-in Start and Due only). Pivots are named, shared views computed by one pure engine function that
returns the same chart, table and number bodies slides and docs already render. A doc figure or a chart, table or number
slide can be linked to a pivot; it changes only when Recalculate runs (one registry tool for the app and agents), and a
check warns when recalculated values may have made the words around them wrong. The table tools are rewritten in table
words with thin descriptions and a tested size budget. Shipped in three phases. Decisions: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript (strict), React 18

**Primary Dependencies**: Vite, Tailwind + shadcn/ui (app chrome), lucide; no new dependencies

**Storage**: Postgres (Neon) via `api/_lib/db.ts`: three new jsonb columns on `roadmaps` (`builtins`, `layout`, `pivots`);
row values stay in `issues` (columns and `fields` jsonb). Linked figures live inside deck slide JSON and doc files as
today, with a `from` key

**Testing**: vitest (`tests/unit`) for the engine, ops, pivots, merge, checks, tools and the tool budget; Playwright
(`tests/browser`) for the table header, views, linked figures and the review page

**Target Platform**: Browser app + Vercel functions (`api/`) + MCP tools (`src/engine/tools`)

**Project Type**: Web application, single repo (`src/engine` framework-free, `src/app` React, `api/` functions)

**Performance Goals**: A pivot over 2,000 rows computes in well under a frame in the browser (one pass, linear in rows);
Recalculate of every linked figure in a 30-slide deck in one request under 2 s; table open time unchanged

**Constraints**: No `any`, no inline styles; slides and docs render linked figures with `slides.css`/`components.css`/
`doc.css` unchanged; checks warn, never rewrite; table tool definitions ≤ 13,782 characters (FR-034); `INSTRUCTIONS`
under 2,000 characters; existing roadmaps unchanged after migration (SC-003)

**Scale/Scope**: Up to 30 fields per table (existing `MAX_FIELDS`), pivots up to 50 groups × 12 split values (fit rules
apply beyond), ~12 table tools, 3 presets

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Status |
|---|---|---|
| I. Taste Is the Product | Header menus, drag and resize use the app's shadcn parts with the full micro-interaction floor; linked figures render through the same components and are checked at full size in both styles and themes; the source line shows in edit mode only (chrome stays silent) | Pass |
| II. Configure, Never Design | Pivots emit the existing body vocabulary (`mark: 'auto'`, `stacking: 'auto'`, `format`); the chart rules choose the form; the agent picks columns and values, never looks; presets are data | Pass |
| III. Thin Harness | One pure pivot function; no new chart-choosing logic; recalculation only on request; old roadmap tools and `FieldsEditor` deleted outright, no aliases | Pass |
| IV. One Set of Parts | One picker and one source line shared by doc and deck screens; one number formatter for cells, pivots and figures; the table header reuses `FieldIcon`, `FieldOptions`, `MenuParts` | Pass |
| V. Fix at the Engine | Pivot, merge, formats and checks live in `src/engine`; every writer (app, in-app agent, MCP) goes through the same ops and tool | Pass |
| VI. Checks Warn, Never Rewrite | L1 warns after a recalculation; editing a linked body warns instead of dropping the link; writes to switched-off built-ins are refused with a reason; nothing rewrites a title | Pass |
| VII. Test First, Verify at Full Size | Each task starts with failing tests; quickstart renders linked chart, table and number slides at full size in both styles and themes; the tool budget is a test | Pass |

Post-design re-check (after Phase 1): unchanged, Pass. Note for the owner: adding `from` to the chart, table and number
templates is a template change (code-gated); it is in scope of the approved spec (FR-022).

## Project Structure

### Documentation (this feature)

```text
specs/002-tables-pivots/
├── spec.md
├── plan.md              # this file
├── research.md          # decisions and alternatives (R1–R14)
├── data-model.md        # Table, Row, Field, Built-in, View, Pivot, Linked figure
├── quickstart.md        # end-to-end validation
├── contracts/
│   ├── table-tools.md       # the MCP tool surface and its budget
│   ├── linked-figure.md     # the `from` key, merge and check rules
│   └── check-messages.md    # what the new checks and refusals say
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
src/engine/roadmaps/
├── types.ts          # Roadmap gains builtins, layout, pivots; FieldType + url/email/checkbox; FieldDef.format; FieldValue + boolean
├── builtins.ts       # NEW: BuiltinId, what each built-in enables (views, filters, checks), refusals
├── presets.ts        # NEW: blank, roadmap, investors
├── format.ts         # NEW: numberText / unit choice, on the chart's fmt
├── fields.ts         # new types, value checks, type-change conversions
├── ops.ts            # roadmap op gains builtins, layout, pivots; writes to off built-ins refused; rollover gated
├── tree.ts           # sub-rows off → every row top level
├── view.ts           # ViewSettings.hidden; columns from layout; chips for new types
├── checks.ts         # roadmap checks gated by built-ins
└── pivot.ts          # NEW: pivotResult, pivotBody

src/engine/linked.ts           # NEW: LinkedFrom type, mergeLinked (keep choices, replace data), diffValues → changed
src/engine/slides/schema.ts    # `from` allowed on chart, table, number templates
src/engine/agent/checks.ts     # L1 (slides); linked-body edit warning
src/engine/docs/checks.ts      # L1 (doc figures)

src/engine/tools/
├── tables.ts          # list_tables, create_table, get_table, list_rows, get_row (replaces roadmaps.ts)
├── table-writes.ts    # write_rows, set_table (replaces roadmap-writes.ts, roadmap-tree-writes.ts)
├── table-text.ts      # write_row_text, add_row_comment (replaces roadmap-issue-text.ts)
├── pivots.ts          # NEW: write_pivot, get_pivot
├── recalculate.ts     # NEW: recalculate
├── guide-text.ts      # table guide (rules moved out of descriptions)
└── instructions.ts    # "tables"

api/_lib/
├── db.ts              # migration: builtins, layout, pivots on roadmaps
├── db-roadmaps.ts     # read/write the new columns
└── roadmap-service.ts # table reads for recalculate; workspace check

src/app/components/roadmap/
├── TableHeader.tsx    # NEW: ＋ menu (types + built-ins), header menu, drag to reorder, edge resize
├── FieldTypeMenu.tsx  # NEW: the type list shared by ＋ and change type
├── PivotView.tsx      # NEW: renders a pivot through the doc figure renderer
├── PivotEditor.tsx    # NEW: rows, split, value, filters, show as (from the view bar)
├── ViewNeeds.tsx      # NEW: empty state naming what a view needs
├── GanttControls.tsx  # start/end column pickers
├── cells/             # url, email, checkbox, formatted number cells
├── NewRoadmap.tsx     # becomes the preset picker
└── FieldsEditor.tsx   # DELETED
src/app/components/
├── TablePicker.tsx    # NEW: "From a table" select-then-confirm, shared by doc and deck screens
└── LinkedSource.tsx   # NEW: edit-mode source line with Recalculate and Unlink, shared

tests/unit/            # pivot, format, fields, ops (built-ins, layout, pivots), linked merge, L1, tools, tool budget, migration
tests/browser/         # table header, built-ins, view needs, pivot view, linked figure in doc and slide
```

**Structure Decision**: The existing single web-app layout. Internal folders and ids keep the `roadmap`/`issue` names
(spec assumption); user- and agent-facing words say table, row and pivot.

## Phases (delivery)

1. **Phase 1, the table** (FR-001 to FR-012, FR-031 for tables, FR-033/034): migration and ops (R1–R3), field types and
   formats (R4–R5), presets (R13), header UI (R14), views that follow the columns (R6), table tools and guide (R11).
2. **Phase 2, pivots** (FR-013 to FR-021): `pivot.ts` (R7), pivots on the row and in ops, pivot view and editor,
   `write_pivot` and `get_pivot`.
3. **Phase 3, linked figures** (FR-022 to FR-030, FR-032): `linked.ts` and schema `from` (R8), `recalculate` (R9), L1 and
   the edit warning (R10), picker and source line, review-page starters for linked slides checked at full size.

Each phase keeps the tool budget test green and ships on its own.

## Complexity Tracking

| Choice | Why needed | Simpler alternative rejected because |
|---|---|---|
| Renaming the roadmap tools (12 new names) | The agent must see tables and rows, and merging by action is what keeps the budget | Keeping names: agents would make a CRM with `create_issues`; descriptions alone cannot fix that |
| `from` key on three templates | Linked figures on slides (owner decision) | A separate linked-figure template would duplicate chart, table and number |
