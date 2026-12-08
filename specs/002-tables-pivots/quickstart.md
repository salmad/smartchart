# Quickstart: validating tables, pivots and linked figures

Run after each phase. References: [data-model.md](./data-model.md), [contracts/](./contracts/).

## Prerequisites

- `.env` with the database and model keys; `npm run dev` (app and `/api` locally).
- A test workspace with two members, one existing roadmap with sprints, sub-rows and dates, and one deck and one doc.

## Automated

```bash
npm test
```

```bash
npm run lint
```

```bash
npm run build
```

```bash
npm run test:browser
```

Expected: all green, including the pivot, format, fields, ops, linked-merge, L1 and tool-budget unit tests, and the
browser specs for the table header, built-ins, the Gantt's needs, pivot view and linked figures. The budget test prints the
`tables` group size; it must be ≤ 13,782.

## Phase 1: the table

1. Open the existing roadmap. Compare with `main`: every column, value, view (Table, Gantt, Matrix, Sprints, Checks) and
   filter is as before (SC-003).
2. Switch Sprint off: the Sprints view and the sprint column go; switch it on: every sprint value is back. Repeat for each
   built-in; with sub-rows off, children show as top-level rows and return under their parents when on.
3. New table → Investor CRM: Name, Stage, Cheque (£), Last contact, Owner, Website; no status, dates or keys.
4. ＋ at the end of the header → URL → "Deck link": the column appears with its first cell focused (≤ 3 actions, SC-002).
   Open a header menu by keyboard: arrows move, Escape closes, focus returns (SC-009).
5. Drag Owner before Stage and widen Website; sign in as the second member: same order and widths. Hide Website as the
   second member: the first member still sees it.
6. Enter ten investors with every type; Cheque 1500000 shows "£1.5m"; filter "Stage is not Passed", sort by Last contact.
   Time it from the new-page menu: under 10 minutes (SC-001).
7. In the investor table (Start and Due off), open Gantt: it names Start and Due and offers to switch them on; switch
   them on, give two rows dates: bars appear; drag one: its Start and Due change. Last contact never makes a bar.
8. Over MCP (Claude Code against local `/mcp/v1`): `create_table` preset investors, `set_table` a new field,
   `write_rows` create eight rows. The agent read `get_guide("table")` first.

## Phase 2: pivots

1. ＋ Pivot: rows Stage, value sum of Cheque, filter Stage is not Passed, show as chart, name "Pipeline by stage". Check
   every bar against a hand count of the rows (SC-004); "No stage" is last.
2. Second pivot "Cheques by owner": rows Stage, split Owner, show as table, with a Total.
3. As the second member: both pivot views are in the switcher.
4. Delete the Cheque field: both pivots say what is missing; undo restores them.
5. Over MCP: `write_pivot` create, `get_pivot` returns the same figures.

## Phase 3: linked figures

1. In the doc: insert from a table → Investors → Pipeline by stage → chart. It looks like a hand-made chart; the source
   line shows in edit mode only.
2. Change two cheques in the table. Reload the doc, open read view, the share link and the PDF: old figures everywhere
   (SC-005).
3. Recalculate: new figures; caption unchanged; L1 lists the changes. Edit the caption: L1 clears.
4. Board deck: a chart slide titled "Pipeline doubled to £7.5m in November" linked to the pivot. Change the table,
   Recalculate: L1 and R11 fire; nothing rewrote the title (SC-006). Recalculate again with no table change: no L1.
5. Edit a bar value by hand on the linked slide: L2 warns; Unlink: the warning and the source line go, the figure stays.
6. Delete the pivot: the source line says "Source table not found", Recalculate is disabled, Unlink works.
7. Full size: on the review page add linked chart, table and number starters and open each with
   `/src/dev/review.html?only=<i>&full=1`, in consulting and pitch, Ink and Paper (`?theme=paper`): no gaps, overflow or
   collisions; identical to the same data hand-made (SC-007).
8. Over MCP, the User Story 6 request end to end in one live run: table, rows, pivot, linked figure in the doc, then
   "recalculate the figures in my board deck" (SC-008). `next` carries L1 where values changed.
