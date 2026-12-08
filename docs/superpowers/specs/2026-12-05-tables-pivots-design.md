# Tables, pivots and linked figures: design

Status: background to `specs/002-tables-pivots/spec.md` (2026-12-08). That spec, its plan and its contracts are the
source of truth for what was built; where they differ from this draft, they win. Kept for the reasoning behind the
decisions (the options weighed, the owner's choices). Draft written 2026-12-05.

## Why

Makers already keep the numbers behind their case in a list somewhere: a founder's investor pipeline, an operator's
initiative tracker. Today that list lives in Airtable, Notion or a spreadsheet, and its numbers are retyped into the deck
and the update doc. We want the list in Occam, so the figures in a doc or slide come straight from it and stay correct.

The first case, from the owner: a founder makes an investor CRM in minutes (stage, cheque, last contact, owner), then puts
"pipeline by stage" into the monthly investor update doc and the board deck.

**The narrative (owner, 2026-12-05): everything is a table; a Gantt, a pivot, a table or a list is just a view of it.** The
data lives once, as rows and columns. A roadmap is a table seen as a Gantt; a pipeline chart is the same table seen as a
pivot. Product copy, the app's words, the agent's guide and the code's shape all say this one thing.

The views: **Table** (today's list, grown into Airtable-style header and cell editing; there is no separate list or grid
view), **Gantt**, **Matrix**, **Sprints** and **Pivot**. Table, Gantt, Matrix and Sprints stay fixed tabs whose settings are
saved in the browser, as today. Pivots are the only views saved on the server, named, as many as the table needs (owner's
choice, 2026-12-05).

This is a product feature for Occam's makers, not a one-off for the owner's raise. It fits persona 1 (the founder: raising,
investor updates, board meetings) in `docs/product/USERS.md`. It does not make Occam a general CRM or Airtable rival: the
table exists to feed the case.

## Goals

1. **One kind of page, the table.** The roadmap becomes a table whose built-in columns switch on and off. A roadmap is one
   preset of it, the investor CRM another.
2. **Fields added Airtable-style,** from the table's header, not a settings dialog.
3. **Pivots:** a saved pivot of a table (group, optional split, a value, filters) shown as a pivot table, a chart or a
   single number. Each pivot is a view of the table, next to Table, Gantt and Matrix.
4. **Linked figures in docs and slides:** a chart, table or number made from a pivot. It changes only when the maker
   recalculates it.
5. **Agents can do all of it over MCP:** make a table from a preset, add fields, make a pivot, put it in a doc or on a slide,
   recalculate.

## Non-goals (this design)

- Changing status. It keeps its fixed list (Backlog, To do, In progress, Blocked, Done, Cancelled) and its behaviour. Custom
  stages may come later (FUTURE.md #37); for now a CRM uses its own Stage choice field.
- Formulas, lookups, links between tables, rollups across tables.
- Importing from Airtable, CSV or Google Sheets (a natural next step; FUTURE.md #36).
- Saving the table's own views (filters, grouping, columns) on the server. They stay in the browser as today. Only pivots
  are saved on the server.
- Automatic refresh of linked figures, anywhere.
- Automations, forms, email sync, CRM integrations.

## Anti-goals (a failure even if it works)

- A figure on a slide or in a doc that changes without the maker asking. A deck that was sent must keep saying what it said.
- Linked figures that look different from hand-made ones. They render through the same components, fitters, colours and checks.
- A table screen that feels like a spreadsheet bolted on: it holds the roadmap's bar of polish (Linear-level), shadcn
  micro-interactions as the floor.
- The roadmap getting worse for people who use it as a roadmap today.
- Code that rewrites the maker's words. When recalculation makes a title wrong, a check says so; nothing rewrites it.

## Constraints

- Rules in `CLAUDE.md`: one set of parts (reuse `components/ui` and the roadmap's own parts), no `any`, no inline styles,
  checks warn and never rewrite, thin harness.
- The roadmap code is suspect (built by a weaker model, see memory): rewrite freely where it gets in the way, delete superseded
  code outright, no shims.
- Storage today: `roadmaps` and `issues` tables in Postgres (`api/_lib/db.ts:251`), custom field values in `issues.fields`
  (jsonb, GIN index), field definitions in `roadmaps.fields`. Built-in columns are real columns on `issues`: `status`,
  `assignee`, `start_date`, `due_date`, `sprint`, `parent_id`.
- Figures: docs hold figures as `{ type: 'figure', kind, body }` blocks (`src/engine/docs/types.ts:21`); slides hold
  `chart`, `table` and `number` bodies (`src/engine/types.ts`). Both render through `src/engine/components`. A pivot's job is
  only to produce one of those bodies.
- Ids stay `roadmap` / `issue` in code, storage and existing MCP tool names (the brand memory keeps old ids); user-facing words
  change.

## Approaches considered

- **A. Switchable built-in columns (chosen).** Keep the `issues` columns, let each table switch them on or off, make views
  depend on what is on. Moderate rewrite (menus, views, presets), storage barely changes, keeps everything the roadmap does well.
- **B. Everything is a field (Airtable's model).** Status, assignee, dates and sprint become ordinary fields; Gantt is told which
  date fields to use. Most flexible, but moves the data out of the columns and rewrites Gantt, sprints, checks and the MCP tools;
  the roadmap loses polish for a while.
- **C. A roadmap with columns hidden plus custom status.** Cheapest, but leaves a roadmap pretending to be a table with sprint
  and parent logic underneath.

The owner chose A, with status left unchanged.

For linked figures, the owner chose **recalculate on request only** over refreshing on open: a figure keeps its stored body
until the maker presses Recalculate.

## The design

Built in three phases. Each is usable on its own and ships separately.

### Phase 1: the table

**Naming.** In the app, the page kind is called **Table** (new-page menu, sidebar icon, empty states). A roadmap is a table
made from the Roadmap preset. Code and MCP ids stay `roadmap` (proposal; see "Left to the builder").

**Built-in columns, per table.** A table stores which built-ins it has: `status`, `assignee`, `start`, `due`, `sprint`,
`subrows` (parent and child rows). This is a table-level setting saved with the table (a new `builtins` list on `roadmaps`),
not a per-person display toggle. Switching one off hides it everywhere for everyone and keeps the stored values, so switching
it back on restores them. The row title is always there; the table can rename its header ("Name" for a CRM).

Views follow the built-ins:
- Gantt needs `start` and `due`.
- Sprints need `sprint` (and the existing sprint rhythm).
- Matrix needs at least one choice field, or `status`.
- Checks run only the checks whose columns are on (a check about due dates needs `due`).
- Filters, sort and grouping offer only columns that are on.

Status keeps its fixed list and behaviour when on. "Hide done" and progress roll-ups need `status`; with it off they are not
offered.

**Adding and editing fields, Airtable-style.** The FieldsEditor dialog gives way to the header itself:

```
 Name ▾         Stage ▾        Cheque ▾      Last contact ▾   Owner ▾    ＋
 Balderton      ● Pitched      £1.5m         12 Nov           SM
 Seedcamp       ● DD           £500k         28 Nov           SM
```

- **＋** at the end of the header opens a menu: field types first, then a "Built-in" section listing the built-ins that are
  off. Picking a type asks for a name inline; the column appears and its first cell takes focus.
- **A header's menu** (click the header): rename, change type (where the values convert; otherwise refuse and say why), edit
  options (choice), number format (number), sort, filter, group by, hide from my view, delete. Delete keeps today's
  confirmation with the count of filled cells. A built-in's menu has "Switch off" instead of delete.
- **Drag a header** to reorder (the table's field order); **drag its edge** to resize (width saved with the table).
- Keyboard: the menu items reachable by arrow keys; Escape closes; focus returns to the header.

Column widths and order are table-level (everyone sees the same). "Hide from my view" stays a per-person, browser-saved display
setting, as columns are today.

**New field types.**
- `url`: shown as the domain, opens in a new tab.
- `email`: shown as the address, opens a mail link.
- `checkbox`: a tick; filterable as is / is not; groupable.
- Number formats on `number`: plain, currency (one currency symbol per field), percent. Values stay plain numbers; the format
  is display only. Compact display for large currency figures (£1.5m).

**Presets.** "New table" offers:
- **Blank:** title only.
- **Roadmap:** today's columns (status, assignee, start, due; sprints and sub-rows as today).
- **Investor CRM:** status off; fields Stage (choice: Intro, Pitched, DD, Term sheet, Committed, Passed), Cheque (number,
  currency), Last contact (date), Owner (person), Website (url).

Presets are data, kept in one place in the engine, not separate code paths.

**Agents.** `create_roadmap` takes a preset; `set_fields` covers the new types and formats; a way to switch built-ins on and
off (a field on `set_fields` or the roadmap update). The roadmap guide (`get_guide` "roadmap") gains a short section on tables
and presets. User-facing tool descriptions say "table".

### Phase 2: pivots

**What a pivot is.** A saved definition on a table:
- **Rows:** one column to group by: a choice field, status, assignee or a person field, a checkbox, or a date field or
  built-in date bucketed by week, month or quarter. Rows with no value form one group, shown last, named by the column
  ("No stage").
- **Split (optional):** a second column of the same kinds. Becomes the pivot table's columns, or the chart's series.
- **Value:** count of rows, or sum, average, min or max of a number field. The number field's format carries to the result.
- **Filters:** the same filter chips as the table, saved with the pivot.
- **Shown as:** pivot table, chart, or number (a single value: no rows, no split). The chart's form is chosen by the existing
  chart rules (categories make bars; dates make a time series); the maker can override where the chart allows.
- **Name:** given by the maker or agent ("Pipeline by stage").

Group order follows the column's own order (a choice field's option order, status order, date order); for person fields,
by value descending.

**Where it lives.** Saved on the server, shared with everyone who can open the table (a new `pivots` store keyed by table;
the builder picks a table or a jsonb list on `roadmaps`). Pivots appear as views in the table's view switcher, after the
built-in views, with "＋ Pivot" to make one:

```
 Investors   Table  Gantt  Matrix  │ Pipeline by stage  Cheques by owner  ＋ Pivot
 ─────────────────────────────────────────────────────────────────────────
  Pitched     ████████████  £4.5m
  DD          ██████        £2.0m
  Term sheet  ███           £1.0m
```

A pivot view is always live (it is the table's own view). Its settings open from the view's bar, grouped (bars hold only the
object's controls). It renders through the same components as docs, at doc scale.

**The engine.** One pure function in `src/engine/roadmaps` (say `pivot.ts`): `(table, rows, pivot) → body`, where body is a
`Chart`, `Table` or number body as slides and docs already take. No React, no storage; unit-tested.

**Agents.** Tools to create, update, list and delete pivots on a table, and to read a pivot's current result.

### Phase 3: linked figures in docs and slides

**The link.** A chart, table or number in a doc figure or on a slide can carry a link: `{ roadmapId, pivotId,
calculatedAt }`. The figure's body is stored as today. The link only says where it came from.

**Recalculate only on request.** A linked figure never changes on its own: not on open, not when presenting, not in share
links or PDFs. It changes when the maker (or an agent asked to) presses **Recalculate**. Then the pivot is computed from the
table as it is now and the figure's data is replaced.

What recalculation replaces: the data (categories, series values, table rows and cells, the number's value). What it keeps:
the maker's choices around the data (caption, notes, title, takeaway, source). Marks tied to positions (a highlight, an
annotation, a note's point) are kept when their category still exists and dropped with a warning when it does not.

**Making one.**
- In a doc: insert a figure "From a table", pick the table and the pivot (select-then-confirm picker). The figure is made
  with the pivot's current result.
- On a slide: the chart, table and number templates get "From a table" the same way, in edit mode and through the agent.

**Chrome.** In edit mode only, a quiet line under a linked figure: "From Investors · Pipeline by stage · 3 Dec", with
**Recalculate** and **Unlink**. Nothing shows in present mode, read view, share links or PDFs. Unlink drops the link and
leaves an ordinary figure.

**Checks after a recalculation.** Recalculation can make the words around a figure wrong ("Pipeline doubled to £7.5m").
- The existing R11 check (headline figures must be on the slide) already catches a title whose figure is no longer in the
  data.
- Add one warning on the slide or doc figure after a recalculation that changed values: "The figures changed when recalculated:
  check the title still holds", listing what changed. It clears when the title, takeaway or caption is next edited or the
  maker dismisses it.
- Nothing rewrites the words. The agent can offer a new title when asked.

**Access.** Recalculating needs read access to the table and edit access to the doc or deck. A reader of a shared doc or deck
sees the stored figure and never needs the table. If the table or pivot is gone, the figure stays as it was, the line says
"Source table not found", and Recalculate is disabled; Unlink still works.

**Agents.** Over MCP: put a linked figure in a doc or on a slide from a pivot, recalculate one or all linked figures in a
doc or deck, and see each figure's link and when it was last calculated (`get_doc`, `read_slide`). Tool results after a
recalculation carry the changed-values warning in `next`, like other checks.

## Decided by the owner

- Product feature for makers, not a one-off.
- One kind of page: the roadmap becomes the table (approach A).
- Status unchanged for now.
- Built-in columns switchable; fields added from the header, Airtable-style.
- Pivots (pivot into a table or chart) as views of the table.
- Pivots embeddable in docs and on slides.
- Linked figures change only when the maker presses Recalculate.
- The narrative: everything is a table; Table, Gantt, Matrix, Sprints and Pivot are views of it.
- One Table view (today's list, with Airtable-style editing), not separate Grid and List views.
- Only pivots are saved on the server as named views; the other views stay fixed tabs saved in the browser.
- The table's saved summary is called a **Pivot** everywhere (app, code, MCP), because "summary" is already a slide template
  and doc figure and the agent would confuse them.
- A pivot counts and sums **every row**, parents and sub-rows alike (as Airtable does); filters can exclude either. The pivot
  editor says so in one line where the value is chosen, so a parent holding its children's total is not counted twice by
  surprise.

## Proposed in this design (the owner can overrule)

- Status is one of the switchable built-ins (off in the CRM preset).
- The page kind is called "Table" in the app; code and MCP ids stay `roadmap`.
- New field types: url, email, checkbox; number formats plain, currency, percent.
- Presets: Blank, Roadmap, Investor CRM.
- Column order and widths are table-level; hiding a column stays per person.
- Pivots saved on the server and shared; the table's other views stay in the browser.
- The changed-values warning after a recalculation.
- Three phases, shipped in order.

## Settled after the builder check (Claude's calls; the owner can overrule)

- **A figure keeps its own form.** When inserting, the maker picks chart, table or number (number only for a pivot with no
  rows or split). The pivot's "shown as" is only its view's default. The link stores the chosen form:
  `{ roadmapId, pivotId, form, calculatedAt, changed? }`. Recalculate reshapes the pivot's current result into that form,
  following the pivot's current definition (its grouping, split, value and filters). It keeps the figure's own chart
  overrides (stacking, kind where valid) and the marks rules above. If the pivot can no longer fill that form (a number from
  a pivot that now has rows), Recalculate refuses and says why.
- **The changed-values warning is stored, for every editor and the agent.** Recalculation that changes values writes
  `changed` into the link: the before and after for each changed value. Checks read it from the content, so they stay pure
  functions of the slide or doc. Editing the title, takeaway or caption, or dismissing the warning, removes `changed`. Both
  the doc file format and the slide schema carry the link.
- **Sub-rows off shows children flat.** Switching `subrows` off keeps every row and shows children as ordinary rows; parent
  links are kept and come back when it is switched on.
- **Same workspace only.** A doc or deck links only to tables in its own workspace; the picker shows only those. A table
  that is gone, or that the maker can no longer read, shows "Source table not found".
- **Main bodies only for now.** A link sits on the chart, table or number body of those templates and doc figures, not on a
  pair's halves. The link is stored on the body, so halves can get links later without a format change.
- **Numbers are stored formatted.** A number's value is the formatted text from the field's format ("£1.5m"). Its caption is
  written once when the figure is made (the pivot's name) and is the maker's to edit after that; Recalculate never
  changes it.

## Left to the builder

- How `builtins`, widths and pivots are stored (columns or jsonb), and the migration for existing roadmaps (all built-ins
  on, matching today).
- Which value conversions "change type" allows.
- The exact chart form per pivot shape, within the existing chart rules.
- Whether the MCP tools get new names for tables alongside the old ones, or only new descriptions.
- How the figure link is represented in the doc file format (`src/engine/docs/serialize.ts`) and the slide schema.
