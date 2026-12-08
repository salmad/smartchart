# Feature Specification: Tables, pivots and linked figures

**Feature Branch**: `002-tables-pivots`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "In addition to docs and slides, add tables: scrollable, filterable, something like Airtable,
so I can quickly make a CRM of my investor engagement status, and get views of a table into a dashboard. Add a way to
summarise a table like a pivot into a summary table or chart; the chart can be embedded in a doc or on a slide, or be one
of the table's views. Narrative to push: everything is a table; Gantt, pivot, table and list are just views."
Decided in conversation: a product feature for makers, not a one-off; the roadmap becomes the table (no fourth kind of
page); status keeps its fixed list; built-in columns are switchable; fields are added from the header, Airtable-style; the
saved summary is called a **Pivot**; pivots count every row; only pivots are saved as named views on the server; one Table
view (no separate grid and list); linked figures change only when the maker presses Recalculate; slides get linked figures
too; new tables start from the Blank, Roadmap or Investor CRM preset (kept by the owner after weighing "the agent builds
it from a request" instead). Background and the approaches considered: `docs/superpowers/specs/2026-12-05-tables-pivots-design.md`.

## The narrative

Everything is a table. The data lives once, as rows and columns; **Table, Gantt, Matrix, Sprints and Pivot are views of
it**. A roadmap is a table seen as a Gantt; a pipeline chart is the same table seen as a pivot. Product copy, the app's
words, the agent's guide and the shape of the work all say this one thing.

As in Airtable and Google Sheets, a view is the table configured to look a certain way. A Gantt is any table with the
built-in Start and Due dates switched on (the Gantt always draws from those two, never from other date fields); a Matrix
is any table with choice columns chosen as its rows and columns; a Pivot picks its rows, split and value (owner,
2026-12-06).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Make an investor CRM in minutes (Priority: P1)

A founder who is raising starts a new table from the Investor CRM preset. It comes with Stage, Cheque, Last contact, Owner
and Website columns. They add a "Warm intro from" column from the ＋ at the end of the header, type in their investors,
filter to "Stage is not Passed" and sort by Last contact. Cheques read as currency (£1.5m), websites open in a new tab.

**Why this priority**: It is the request that started the feature, and it proves the roadmap can serve as a general table.
Every later story needs a table that holds this kind of data.

**Independent Test**: Make an Investor CRM table, add a field from the header, enter ten investors with every field type,
filter and sort. No roadmap-only column (sprints, Gantt dates) appears anywhere, and nothing needed a settings dialog.

**Acceptance Scenarios**:

1. **Given** the new-page menu, **When** the maker picks Table and the Investor CRM preset, **Then** a table opens with
   Name, Stage (Intro, Pitched, DD, Term sheet, Committed, Passed), Cheque (currency), Last contact, Owner and Website
   columns, and no status, assignee, start, due or sprint columns.
2. **Given** a table, **When** the maker presses ＋ at the end of the header, picks a type and types a name, **Then** the
   column appears at the end and its first cell takes focus.
3. **Given** a column, **When** the maker opens its header menu, **Then** they can rename it, change its type (where the
   values convert, otherwise told why not), edit its options, set a number format, sort, filter, group by, hide it from
   their own view, or delete it (with a confirmation that says how many cells hold a value).
4. **Given** a column, **When** the maker drags its header or its edge, **Then** the column moves or resizes, and every
   other person opening the table sees the same order and widths.
5. **Given** URL, email, checkbox and currency fields, **When** values are entered, **Then** a URL shows its domain and
   opens in a new tab, an email opens a mail link, a checkbox shows a tick, and a currency number shows compactly (£1.5m)
   while holding the plain number.

---

### User Story 2 - The roadmap is a table, and keeps working (Priority: P1)

Someone who already uses a roadmap opens it after the change. It looks and works as before: status, assignee, dates,
sprints, sub-rows, Gantt, Matrix and Sprints. In the app it is now called a table. They switch the Sprint column off for a
table that doesn't use sprints, and the Sprints view disappears; switching it back brings back every value.

**Why this priority**: The roadmap must not get worse for the people who use it as a roadmap (an anti-goal), and "the
roadmap is the table" is only true if switching columns works.

**Independent Test**: Open an existing roadmap, compare against today, then switch each built-in column off and on and
confirm the views and values follow.

**Acceptance Scenarios**:

1. **Given** an existing roadmap, **When** it is opened after the change, **Then** every built-in column is on and every
   view, value, filter and check behaves as before.
2. **Given** an investor table with Start and Due switched off, **When** the maker opens the Gantt view, **Then** it says
   the Gantt needs Start and Due and offers to switch them on, rather than drawing an empty chart; once on, each row with
   dates shows as a bar, and dragging a bar changes its Start and Due.
3. **Given** a table with other date fields (Last contact), **Then** the Gantt never draws from them; only Start and Due
   make its bars.
4. **Given** a table with the sprint column off, **Then** the Sprints view is not offered; with status off, "hide done" and
   progress are not offered; with no choice field and status off, the Matrix asks for a choice column.
5. **Given** a table with sub-rows, **When** the maker switches sub-rows off, **Then** every row stays visible as an
   ordinary row; switching sub-rows back on restores each child under its parent.
6. **Given** the ＋ menu, **Then** built-in columns that are off are listed under "Built-in", and switching one on feels the
   same as adding a field; a built-in's header menu offers "Switch off" instead of delete.
7. **Given** the new-page menu, **Then** it offers Blank, Roadmap (today's columns) and Investor CRM.

---

### User Story 3 - See the pipeline by stage as a pivot (Priority: P2)

The founder adds a pivot to their investor table: rows by Stage, value "sum of Cheque", filter "Stage is not Passed",
shown as a chart. They name it "Pipeline by stage". It appears as a view beside Table, Gantt and Matrix, and anyone who
opens the table sees it. A second pivot, "Cheques by owner", splits stage by Owner and shows as a table.

**Why this priority**: It is the "summarise like a pivot" request, and linked figures (stories 4 and 5) are made from pivots.

**Independent Test**: Make two pivots on the CRM table (one chart, one table with a split), check the figures by hand
against the rows, and open the table as another workspace member to see both.

**Acceptance Scenarios**:

1. **Given** a table, **When** the maker presses "＋ Pivot" and chooses rows, an optional split, a value and filters,
   **Then** a named view appears in the view switcher showing the result as a table, a chart or a single number.
2. **Given** rows grouped by a date, **Then** the maker chooses week, month or quarter buckets.
3. **Given** rows with no value in the grouping column, **Then** they form one group shown last, named by the column
   ("No stage").
4. **Given** a value of count, sum, average, min or max, **Then** every row that passes the filters counts once, parents and
   sub-rows alike, and the pivot editor says so in one line where the value is chosen.
5. **Given** a choice column as rows, **Then** groups follow the option order; for status, status order; for dates, date
   order; for people, the value from high to low.
6. **Given** a chart pivot, **Then** its chart form follows Occam's existing chart rules (categories make bars, dates make a
   time series) and the maker can override it where the chart allows.
7. **Given** a table's rows change, **Then** its pivot views show the new result when opened (a pivot view is always live).

---

### User Story 4 - Put the pipeline in the investor update doc (Priority: P2)

The founder is writing the monthly investor update doc. They insert a figure "From a table", pick Investors → Pipeline by
stage, and choose a chart. The doc shows it like any other chart. Two weeks later, after updating the CRM, the doc still
shows the old figures until they press Recalculate on the figure.

**Why this priority**: It is the "views of a table into a dashboard" request, and the doc is where founders write updates.

**Independent Test**: Link a pivot into a doc, change the table, confirm the doc, its read view, share link and PDF all
still show the old figures; press Recalculate and confirm the new ones appear and the caption is unchanged.

**Acceptance Scenarios**:

1. **Given** a doc, **When** the maker inserts a figure from a table, **Then** they pick a table in the same workspace, one
   of its pivots, and a form (chart, table, or number when the pivot has no rows or split), and the figure appears with the
   pivot's current result.
2. **Given** a linked figure, **When** the table changes, **Then** the figure does not change anywhere (editor, read view,
   share link, PDF) until the maker presses Recalculate.
3. **Given** a linked figure in edit mode, **Then** a quiet line under it reads "From Investors · Pipeline by stage · 3 Dec"
   with Recalculate and Unlink; nothing of this shows outside edit mode.
4. **Given** Recalculate, **Then** the figure's data is replaced from the pivot's current definition and result, while its
   form, caption, notes and chart settings are kept; a highlight or annotation on a category that no longer exists is
   dropped with a warning.
5. **Given** Unlink, **Then** the figure stays as it is and becomes an ordinary figure.
6. **Given** the pivot can no longer fill the figure's form (a number from a pivot that now has rows), **When** the maker
   presses Recalculate, **Then** it refuses and says why.

---

### User Story 5 - Put the pipeline on a board slide, and be told when the title no longer holds (Priority: P3)

The founder's board deck has a chart slide titled "Pipeline doubled to £7.5m in November", linked to the same pivot. A month
later they press Recalculate. The figures change, and the slide's checks say the figures changed and the title may no
longer hold, listing what changed. Nothing rewrites the title; they reword it, and the warning clears.

**Why this priority**: The owner wants slides as well as docs; it reuses the doc mechanism with one added check.

**Independent Test**: Link a pivot to a chart slide with a figure in the title, change the table, recalculate, and confirm
the warning appears for the maker and the agent, and clears on editing the title or dismissing it.

**Acceptance Scenarios**:

1. **Given** a chart, table or number slide, **When** the maker chooses "From a table", **Then** the slide's main body is
   made from the pivot and laid out, coloured and checked exactly as a hand-made one.
2. **Given** a linked slide, **Then** presenting, share links and PDFs show the stored figures and never recalculate.
3. **Given** a Recalculate that changed values, **Then** a warning on the slide (and, in docs, on the figure) lists the
   values before and after and asks to check the title, takeaway or caption; it is seen by every editor and by agents.
4. **Given** that warning, **When** the maker edits the title, takeaway or caption, or dismisses it, **Then** it clears.
5. **Given** a Recalculate that left the values unchanged, **Then** no warning appears.

---

### User Story 6 - Agents do all of it (Priority: P3)

An agent connected over MCP is asked: "make me an investor CRM, add these eight funds, then chart cheque size by stage in
my investor update doc". It makes the table from the preset, adds the rows, makes the pivot and links it into the doc. Later,
"recalculate the figures in my board deck" recalculates every linked figure and reports which titles to check.

**Why this priority**: MCP is Occam's most used channel; a feature the agent can't drive is half a feature.

**Independent Test**: Run the request above through an MCP client against a test workspace and check the table, pivot and
linked figure match what a maker would make by hand.

**Acceptance Scenarios**:

1. **Given** an agent, **Then** it can make a table from a preset, add and change fields (every type and number format),
   and switch built-in columns on and off.
2. **Given** an agent, **Then** it can make, change, list and delete pivots, and read a pivot's current result.
3. **Given** an agent, **Then** it can put a linked figure in a doc or on a slide, recalculate one figure or every linked
   figure in a doc or deck, and see each figure's source and when it was last calculated.
4. **Given** a recalculation that changed values, **Then** the tool result names the changed values and the words to check,
   alongside the other checks it already returns.
5. **Given** the agent's guide, **Then** it speaks of tables, views and pivots, and never confuses a pivot with the existing
   points summary slide.

### Edge Cases

- A linked table or pivot is deleted, or the maker can no longer read it: the figure stays as it was, the edit-mode line
  says "Source table not found", Recalculate is disabled and Unlink still works.
- A field used by a pivot (rows, split, value or a filter) is deleted or changes type: the pivot says which part is missing
  and shows no result until fixed; linked figures keep their stored figures and refuse to recalculate, saying why.
- A choice option used by a pivot is renamed or removed: renames carry through; a removed option's rows join the "No …"
  group.
- A built-in column is switched off while a pivot or filter uses it: the pivot behaves as if the field were missing (above);
  switching it back on restores it.
- A pivot with many groups (over the slide's or figure's capacity): the figure's existing fit rules apply, and the maker is
  warned as for any over-full figure.
- A sum over a currency field and a plain number field cannot be mixed: a pivot has one value, so this cannot happen.
- Two makers recalculate the same figure at once: the second write follows the same conflict rules as any other edit.
- A table opened by a viewer (read-only): pivot views show; adding fields, switching columns and making pivots are not
  offered.
- A doc or deck is copied to another workspace: its linked figures keep their stored figures and show "Source table not
  found".

## Requirements *(mandatory)*

### Functional Requirements

**Phase 1: the table**

- **FR-001**: The app MUST present the roadmap page kind as a **Table** in every user-facing place (new-page menu,
  sidebar, empty states, the agent's guide and tool descriptions); existing roadmaps open as tables.
- **FR-002**: Each table MUST let its editors switch each built-in column on or off for everyone: status, assignee, start,
  due, sprint and sub-rows. Switching off MUST keep the stored values; switching on MUST restore them.
- **FR-003**: Views MUST follow the table's columns. The Gantt MUST draw only from the built-in Start and Due columns
  (never from date fields) and is available only when both are on. The Matrix MUST use any choice columns (or status).
  Sprints MUST need the sprint column. A view whose columns are off or missing MUST say what it needs and offer to switch
  them on or add them, never draw an empty view.
- **FR-003a**: Filters, sorting, grouping, progress, "hide done" and checks MUST offer only what the table's columns
  support. Checks about dates use the built-in Start and Due.
- **FR-004**: Status MUST keep its fixed list (Backlog, To do, In progress, Blocked, Done, Cancelled) and its current
  behaviour when on.
- **FR-005**: The row title column MUST always be present, and its header MUST be renamable.
- **FR-006**: Editors MUST be able to add a field from a ＋ at the end of the header row: pick a type, name it, and start
  filling it, without a settings dialog. Built-ins that are off MUST be listed in the same menu.
- **FR-007**: Each column's header MUST open a menu with rename, change type (refusing with a reason where values cannot
  convert), edit options, number format, sort, filter, group by, hide from my view, and delete (with a count of filled
  cells) or, for built-ins, switch off.
- **FR-008**: Editors MUST be able to reorder columns by dragging headers and resize them by dragging edges; order and
  widths MUST be the same for everyone. Hiding a column MUST stay a per-person view setting.
- **FR-009**: The system MUST offer URL, email and checkbox field types alongside choice, text, number, date and person.
- **FR-010**: Number fields MUST offer a display format of plain, currency (one currency per field) or percent; values MUST
  stay plain numbers.
- **FR-011**: A new table MUST start from one of three presets: Blank, Roadmap and Investor CRM, as described in User
  Stories 1 and 2.
- **FR-012**: The header menus, ＋ menu and drag interactions MUST meet the app's micro-interaction floor (hover, pressed,
  focus-visible, disabled, keyboard reachable, Escape closes, focus returns).

**Phase 2: pivots**

- **FR-013**: Editors MUST be able to make a **pivot** on a table: a name, rows (one column), an optional split (a second
  column), a value (count, or sum, average, min or max of a number field), filters (the table's filter chips), and a form
  (table, chart, or number when it has no rows or split).
- **FR-014**: Rows and split MUST accept choice fields, status, assignee, person fields, checkboxes, and dates bucketed by
  week, month or quarter.
- **FR-015**: A pivot MUST count every row that passes its filters once, parents and sub-rows alike, and MUST say so where
  the value is chosen.
- **FR-016**: Rows with no value MUST form one group, shown last and named by the column.
- **FR-017**: A sum, average, min or max MUST carry the number field's format into the result.
- **FR-018**: Pivots MUST be saved with the table and seen by everyone who can open it, as named views in the view switcher
  after Table, Gantt, Matrix and Sprints. A table MAY have as many pivots as it needs.
- **FR-019**: A pivot view MUST always show the table's current rows.
- **FR-020**: A pivot's result MUST render with the same components, colours, fitting and chart rules as slides and docs.
- **FR-021**: The word "Pivot" MUST be used for this everywhere (app, agent guide, tools), so it is never confused with the
  points summary slide or figure.

**Phase 3: linked figures**

- **FR-022**: Makers MUST be able to make a doc figure, or the main body of a chart, table or number slide, from a pivot in
  the same workspace, choosing its form.
- **FR-023**: A linked figure MUST store its figures and MUST change only when someone with edit access presses
  Recalculate (or an agent is asked to). It MUST NOT change on open, while presenting, in read view, share links or PDFs.
- **FR-024**: Recalculate MUST replace only the figure's data from the pivot's current definition and result, and MUST keep
  its form, caption, notes, title, takeaway, source and chart settings. Marks on categories that no longer exist MUST be
  dropped with a warning.
- **FR-025**: Recalculate MUST refuse, with a reason, when the pivot can no longer fill the figure's form, or when the pivot
  or a field it uses is missing.
- **FR-026**: In edit mode only, a linked figure MUST show its source and the date last calculated, with Recalculate and
  Unlink. Unlink MUST leave an ordinary figure.
- **FR-027**: When a Recalculate changes values, the figure MUST keep a record of the values before and after, and a check
  MUST warn every editor and agent that the title, takeaway or caption may no longer hold, listing the changes. Editing
  those words or dismissing the warning MUST clear it. Nothing MUST rewrite the words.
- **FR-028**: A reader of a shared doc or deck MUST see the stored figures without needing access to the table.
- **FR-029**: A number made from a pivot MUST be stored formatted ("£1.5m"); its caption MUST be written once when the
  figure is made and never changed by Recalculate.
- **FR-030**: Links MUST sit on the main body only (not the halves of a two-part slide or figure) in this feature.

**Agents (all phases)**

- **FR-031**: Agents over MCP MUST be able to do everything in FR-001 to FR-030 that a maker can: make tables from presets,
  manage fields and built-ins, manage pivots and read their results, make linked figures, recalculate, and read each
  figure's source and last-calculated date.
- **FR-032**: Tool results after a recalculation MUST carry the changed-values warning with the other checks they return.
- **FR-033**: The agent MUST receive table detail only when it works on a table (progressive disclosure). Every table, row,
  pivot and linked-figure tool MUST describe itself in one or two lines (what it does and when to use it); field rules,
  value formats, examples and edge cases MUST live in the table guide the agent reads before its first table write.
  Tools that differ only by action (move, delete, update a row) SHOULD be one tool with an action.
- **FR-034**: After this feature, the table tools as a group (existing roadmap tools plus the new table, pivot and
  linked-figure tools) MUST take no more of every agent's starting context than the roadmap tools do today (about 13,800
  characters of tool definitions, measured on 2026-12-05), and the agent MUST still complete User Story 6 end to end.

### Delivery

Built and shipped in three phases, each usable on its own: **Phase 1** (FR-001 to FR-012, with the agent parts of FR-031),
**Phase 2** (FR-013 to FR-021), **Phase 3** (FR-022 to FR-030, FR-032). FR-033 and FR-034 hold in every phase: each phase trims the tools it touches.

### Key Entities

- **Table**: a page of rows in a workspace (today's roadmap). Has a name, its fields, which built-in columns are on, column
  order and widths, and its pivots.
- **Row**: one record (today's issue). Has a title, values for the table's fields and built-in columns, and optionally a
  parent row.
- **Field**: a column the table defines: a name, a type (choice, text, number, date, person, URL, email, checkbox),
  options for choice fields and a format for number fields.
- **Built-in column**: status, assignee, start, due, sprint or sub-rows; switched on or off per table.
- **View**: a way of seeing a table: Table, Gantt, Matrix, Sprints (fixed, settings kept per person) or a Pivot (named,
  saved with the table).
- **Pivot**: a named, saved summary of a table: rows, optional split, value, filters and default form.
- **Linked figure**: a chart, table or number in a doc or on a slide that records its source (table and pivot), its form,
  when it was last calculated, and the values that changed at the last recalculation until the warning clears.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time maker can go from the new-page menu to an investor CRM with ten investors, filtered and sorted,
  in under 10 minutes, without opening a settings dialog.
- **SC-002**: Adding a field from the header takes no more than three actions (＋, pick a type, type a name).
- **SC-003**: Every existing roadmap opens after the change with no lost values and every view and check behaving as
  before; switching any built-in column off and on again loses no value.
- **SC-004**: A maker can make a "pipeline by stage" pivot shown as a chart in under 1 minute, and its figures match a hand
  count of the rows exactly.
- **SC-005**: Across docs, slides, read view, share links and PDFs, a linked figure changes in 0 cases without a
  Recalculate.
- **SC-006**: After a Recalculate that changes a figure named in the title, the maker or agent is warned in 100% of cases;
  after one that changes nothing, in 0 cases.
- **SC-007**: A linked figure is indistinguishable from a hand-made figure of the same data on the review page (same
  layout, colours and checks).
- **SC-008**: An agent over MCP completes the User Story 6 request end to end without the maker touching the app, in a
  live run.
- **SC-009**: Every new control passes keyboard-only use (reach, operate, close, focus returns).
- **SC-010**: An agent that only makes slides or docs starts with no more table tool text in its context than today, and less once
  phase 1 ships; reading the table guide brings in the detail only when a table is involved.

## Assumptions

- Makers are Occam's existing personas, led by the founder (raising, investor updates, board meetings); this is not a
  general CRM or Airtable replacement.
- Status gets no custom stages in this feature; a CRM uses its own Stage choice field.
- Table, Gantt, Matrix and Sprints keep their settings in the browser per person, as today; only pivots are saved with the
  table.
- Links reach only tables in the same workspace.
- Existing roadmaps migrate with every built-in column on, so nothing about them changes.
- The roadmap's code may be rewritten freely where it gets in the way (it is due a rewrite); internal names may stay
  "roadmap" and "issue".
- Out of scope: formulas, lookups and links between tables; importing from Airtable, CSV or Sheets; automatic refresh of
  linked figures; links on the halves of a two-part slide; saving Table, Gantt, Matrix or Sprints views on the server;
  automations, forms, email sync and CRM integrations.
