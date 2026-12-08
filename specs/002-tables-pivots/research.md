# Research: Tables, pivots and linked figures

Every unknown was a decision about this repo, resolved from the code (2026-12-05). Each entry: decision, rationale,
alternatives considered. File references are to the code as it stands on `main`.

## R1. Where table settings live and how they sync

**Decision**: New table-level settings live on the `roadmaps` row as three jsonb columns: `builtins` (which built-in
columns are on), `layout` (column order, widths, the title column's header name, whether row keys show) and `pivots`
(the table's pivots). They change only through the existing `{ op: 'roadmap' }` in `src/engine/roadmaps/ops.ts`, extended
with `builtins`, `layout` and `pivots`. The migration (`api/_lib/db.ts`) adds `builtins jsonb not null default` *all six
on*, so every existing roadmap comes out unchanged (SC-003); new tables set the list from their preset.

**Rationale**: `applyOp` already runs in the browser (`src/app/roadmaps.ts`) and on the server (`api/_lib/db-roadmaps.ts`);
the roadmap's `seq`, events and `roadmap-store` sync carry anything on the row. One save path, no new channel.

**Alternatives**: a separate `pivots` table (more queries and its own sync for something always read with the table;
rejected); moving built-ins into `fields` (approach B, rejected by the owner).

## R2. Column order and widths versus hiding

**Decision**: Split today's per-person `ViewSettings.columns` (`src/engine/roadmaps/view.ts:82`) in two:
- `layout.columns` on the table: the shared order of every column that is on, each with an optional width.
- `ViewSettings.hidden`: the per-person list of hidden column ids.
`mergeView` (`useViewSettings.ts`) converts a saved view once: hidden = every column on the table not in the old
`columns`. The code that appends new fields to a person's view (`RoadmapScreen.tsx:122`) is deleted: a new column
appears for everyone because it is in `layout.columns`.

**Rationale**: FR-008 makes order and widths shared and hiding personal; one list cannot hold both.

**Alternatives**: keep order per person (contradicts FR-008).

## R3. Built-in columns switched off

**Decision**: `builtins: BuiltinId[]` with `BuiltinId = 'status' | 'assignee' | 'start' | 'due' | 'sprint' | 'subrows'`.
Switching off hides the column, its filters, sort, grouping and the views and checks that need it; stored values are
untouched (the `issues` columns stay). With `subrows` off, the tree builder (`tree.ts`) treats every row as top level;
`parent_id` is kept. With `sprint` off, rollover does not run (`rolloverDue` returns false). With `status` off, "hide
done", progress and status-based checks are not offered. Writes to a switched-off built-in are refused with a reason
("Sprint is switched off for this table"), so agents learn it.

**Rationale**: keeps every value, so switching back is lossless (FR-002).

## R4. Field types and value storage

**Decision**:
- `FieldType` gains `url`, `email`, `checkbox`. `FieldValue` becomes `string | number | boolean`.
- A checkbox stores `true` when ticked and nothing when not (absent = unticked, like every empty field), so filters
  "is ticked / is not ticked" are presence checks.
- `url` must parse as `https?://…`; `email` must contain one `@` and a dot after it. Both are validated in `checkValue`.
- `FieldDef` gains `format?: { kind: 'plain' | 'currency' | 'percent'; symbol?: string }` for number fields only.
- Change type converts where lossless: text ↔ url/email (if every value validates), number ↔ text (if every value parses),
  choice → text, checkbox → text ("Yes"). Anything else is refused with the count of values that would not convert.

**Rationale**: smallest change to the jsonb values; presence semantics match how empty fields already work.

## R5. One number formatter

**Decision**: A number field's display goes through one function, `numberText(format, value)` in
`src/engine/roadmaps/format.ts`, built on the chart's `fmt` template (`components/charts/chart-math.ts:8`). Currency is
compact: values are scaled to a unit chosen for the whole column or series (k, m, bn) and rendered with the chart template
form (`£{v}m`). A pivot emits values already scaled plus the matching chart `format` ("£{v}m"), so cells, pivots, charts,
number figures and R11's `numbersIn` all read "£1.5m" the same way.

**Rationale**: charts already speak `£{v}m`; one formatter keeps cells and figures identical (SC-007).

## R6. Views follow the table's columns (Gantt on Start and Due only)

**Decision**: The Gantt keeps drawing from the built-in `start` and `due` only (owner, 2026-12-06); `gantt.ts`,
`GanttLane.tsx` and `useBarDrag.ts` are unchanged apart from being offered only when both built-ins are on. Matrix already
picks choice fields (`liveMatrix`). A view whose columns are off or missing shows an empty state (`ViewNeeds.tsx`) that
names what it needs and offers to switch the built-ins on or add a field. Roadmap checks keep using `start` and `due`.

**Rationale**: FR-003 as the owner set it; no change to the Gantt's date logic.

**Alternatives**: choosing any two date columns per view, as Airtable does (considered and turned down by the owner).

## R7. Pivots: one pure function, two callers

**Decision**: `src/engine/roadmaps/pivot.ts` exports `pivotResult(state, pivot, members, today)` → a `PivotResult`
(groups, optional split, values, unit) and `pivotBody(result, form)` → the slide/doc body: `chart` (`kind: 'bars'`,
`categories`, one series per split value or one series, `mark: 'auto'`, `stacking: 'auto'`, `format`), `table`
(`columns`, `rows`, a total row styled `total`) or `number` (`{ value, caption }`). It writes no chart-choosing logic: the
chart rules already turn `auto` into bars, lines or stacks. The pivot view in the browser and Recalculate on the server
call the same two functions.

Group rules: choice fields and status in their own order; dates bucketed by ISO week, calendar month or quarter, in
date order, with empty buckets between the first and last filled; people and checkboxes by value descending; "No …"
last. Every row that passes the filters counts once (sub-rows too). Filters reuse `chipMatches` from `view.ts`.

**Rationale**: thin harness; one source of truth for the numbers; unit-testable without React or storage.

## R8. Where a figure's link lives, and what keeps it

**Decision**: The link is a `from` key on the object that holds the body: the slide (for chart, table and number
templates) and the doc figure body. Shape in `contracts/linked-figure.md`. `slides/schema.ts` allows `from` on those three
templates (doc figures go through the same schema, `docs/validate.ts`). Hand edits keep the link. A write that replaces
the linked body's data (an agent's `update_slide` with new `chart.series`, a hand edit of a cell) keeps `from` and adds a
warning: "This figure is linked to a table; Recalculate will replace your edit. Unlink to keep it." Nothing is dropped
silently.

**Rationale**: checks warn, never rewrite; the maker decides between their edit and the table.

**Alternatives**: drop the link on any data edit (silent change in behaviour; rejected).

## R9. Recalculate is one registry tool

**Decision**: `recalculate` in `src/engine/tools/` is the only code path. The edit-mode button calls it through
`api/_lib/app-tool.ts`; MCP clients call it directly. Input: the page (deck or doc), and either one figure (slide id or doc
figure id) or `all`. Optional `from` links a figure first (how "From a table" and agents make a linked figure). It reads
the table with read access, writes through the deck or doc service with write access (so versions and undo record it,
writer = the person or agent), and refuses across workspaces. It merges per `contracts/linked-figure.md`, writes
`from.changed` when values changed, and returns the changed-values warning in `next`. The server drops `from.changed` on
any write that changes the title, takeaway, subtitle (pitch) or caption.

**Rationale**: one path for app and agents; history for free.

**Amended during US4 (2026-12-07)**: the one path is the core in `src/engine/linked-calc.ts` (`pivotFill`,
`linkedBody`, `recalculated`, over a `LinkPort` that reads the table with the caller's access), not the tool itself.
`recalculate` wraps it for agents (MCP, REST, the in-app agent). The doc editor runs the same core and applies the
result to its draft (Recalculate sets the figure, "From a table" replaces the slash paragraph), so Save records it as one
version and ⌘Z undoes it: a server call mid-edit would have to save the person's draft unasked and re-read the doc under
the editor. Agent writes other than `recalculate` and `restore_doc_version` are refused when they add or alter a link
(`docs/links.ts`); a person's Save is never refused (L2 comes back as a warning), since a link written by hand only
enables a Recalculate, which checks access and workspace again.

## R10. The changed-values check

**Decision**: a new rule check, `L1`, in `src/engine/agent/checks.ts` (slides) and `src/engine/docs/checks.ts` (doc
figures): it fires when `from.changed` exists and lists each change ("Pitched £3.0m → £4.5m"). It reads content only, so
checks stay pure. Dismiss removes `from.changed` through the same write path. R11 still catches a headline figure that is
no longer on the slide.

## R11. Tool surface and budget (FR-033, FR-034)

**Decision**: The table tools are rewritten with table words and thin descriptions; the old roadmap tool names are
removed outright (no aliases; constitution III). Twelve tools replace thirteen:

| New | Replaces |
|---|---|
| `list_tables`, `create_table` (name, preset), `get_table` | `list_roadmaps`, `create_roadmap`, `get_roadmap` |
| `list_rows`, `get_row` | `list_issues`, `get_issue` |
| `write_rows` (action: create, update, move, delete, restore) | `create_issues`, `update_issue`, `move_issue`, `delete_issue` |
| `set_table` (name, fields, built-ins, layout, sprints) | `set_fields`, `set_sprints` |
| `write_row_text`, `add_row_comment` | `write_issue_body`, `add_issue_comment` |
| `write_pivot` (action: create, update, delete), `get_pivot` | new |
| `recalculate` | new |

Rules, formats, examples and edge cases move to `get_guide("table")` (renamed from `"roadmap"`). The budget is a vitest
test: the summed `JSON.stringify(mcpView(t))` of every tool in group `tables` ≤ 13,782 characters (the `roadmaps` group
measured on 2026-12-05). `INSTRUCTIONS` says "tables" and stays under 2,000 characters. Everything that names the old tools
is updated in the same change: `guide-text.ts`, `tests/unit/roadmap-tools.test.ts`, `tests/unit/tools-registry.test.ts`
and its snapshot, `tests/mcp-eval`, `tests/agent-harness`.

**Rationale**: the narrative ("everything is a table") reaches the agent; merging by action is FR-033.

**Alternatives**: keep roadmap names and change only descriptions (agents would see `create_issues` for a CRM; rejected).
Server-side tool lists per kind (client support varies; the owner chose thin descriptions).

## R12. Things the spec does not name, kept

- **The Checks view** (`layout: 'checks'`) stays; it needs `status` and dates, so it follows R3 like the others.
- **Row keys** ("INV-3") stay: they address rows over MCP. The table asks for no prefix: it is made from the name (as
  `NewRoadmap.tsx` suggests today) and shown in the Roadmap preset only; `layout.keys` switches it per table.
- **Rollover** runs only with `sprint` on (R3).

## R13. Presets

**Decision**: presets are data in `src/engine/roadmaps/presets.ts`: `blank`, `roadmap`, `investors`, each a name
suggestion, `builtins`, `fields` and `layout`. `create_table` and the new-page menu read the same list.

## R14. App parts

**Decision**: the header menus use the app's shadcn `DropdownMenu` and `MenuParts.tsx`; ＋ and the header menu reuse
`FieldIcon`, `FieldOptions` and the delete confirmation from `FieldsEditor.tsx`, which is then deleted. The pivot editor
opens from the view's bar (grouped controls). "From a table" is one picker component shared by the doc and deck screens
(select-then-confirm). The edit-mode source line is one component shared by both screens.
