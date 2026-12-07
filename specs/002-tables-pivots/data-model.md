# Data model: Tables, pivots and linked figures

Types are written as TypeScript for precision; names in code keep `Roadmap`/`Issue` (spec assumption). Decisions behind
each shape: [research.md](./research.md).

## Table (`Roadmap`, row in `roadmaps`)

| Field | Type | Notes |
|---|---|---|
| `id`, `workspaceId`, `name`, `prefix`, `fields`, `nextNumber`, `sprints`, `seq` | as today | |
| `builtins` | `BuiltinId[]` | `'status' \| 'assignee' \| 'start' \| 'due' \| 'sprint' \| 'subrows'`. Migration: all six. Presets set their own |
| `layout` | `TableLayout` | below. Migration: today's default order, no widths, title "Title", keys shown |
| `pivots` | `Pivot[]` | below. Migration: `[]`. At most 20 per table |

```ts
interface TableLayout {
  /** Shared order of every column that is on: built-in ids and field ids. The title column is always first and not listed. */
  columns: { id: string; width?: number }[]
  /** The title column's header ("Name" for a CRM). */
  title: string
  /** Show row keys ("INV-3") in the table. */
  keys: boolean
}
```

Validation (in `ops.ts`, refused with a reason): `columns` holds each enabled built-in and each field exactly once and
nothing else; widths 60–640 px; `title` 1–40 characters. Switching a built-in on appends it to `columns`; off removes it.
Adding a field appends it; deleting removes it.

## Row (`Issue`, row in `issues`)

Unchanged columns. `fields: Record<string, FieldValue>` with `FieldValue = string | number | boolean`.
Built-in values are kept while their built-in is off; writes to an off built-in are refused.

## Field (`FieldDef`)

| Field | Type | Notes |
|---|---|---|
| `id`, `name`, `options` | as today | |
| `type` | `'choice' \| 'text' \| 'number' \| 'date' \| 'person' \| 'url' \| 'email' \| 'checkbox'` | |
| `format` | `{ kind: 'plain' \| 'currency' \| 'percent'; symbol?: string }` | number only; `symbol` required for currency (£, $, €, …) |

Values: `url` = `https?://…`; `email` = one `@` with a dot after it; `checkbox` = `true` (absent = unticked);
percent stores the fraction shown ×100 (0.25 → 25%). Type changes per research R4.

## View settings (per person, browser; `ViewSettings`)

Changes: `columns` is removed; `hidden: string[]` (column ids hidden for this person) is added; `layout` gains `` `pivot:${id}` ``, falling back to `'table'` when the
pivot is gone. Saved views convert once in `mergeView` (hidden = table columns not in the old `columns`).

## Built-in → what it enables

| Built-in | Enables |
|---|---|
| `status` | status column, filter, sort, grouping; "hide done"; progress; Checks view; Matrix without a choice field |
| `assignee` | assignee column, filter, grouping |
| `start`, `due` | their columns; the Gantt (needs both); date checks |
| `sprint` | sprint column; Sprints view; rollover |
| `subrows` | parents and children (`parentId`), indent, roll-ups, move under |

## Pivot

```ts
interface Pivot {
  id: string
  name: string                      // 1–60 characters, unique in the table (case-insensitive)
  rows: PivotAxis | null            // null only with form 'number'
  split: PivotAxis | null
  value: { op: 'count' } | { op: 'sum' | 'avg' | 'min' | 'max'; field: string }  // field: a number field
  chips: Chip[]                     // the table's filter chips (stored, so no name-search chip)
  form: 'table' | 'chart' | 'number' // the view's default form
}
type PivotAxis = { column: string; bucket?: 'week' | 'month' | 'quarter' }  // bucket only for date columns
```

Valid axis columns: a choice field, `status`, `assignee`, a person field, a checkbox field, a date field or `start`/`due`
(with `bucket`). A pivot whose column, value field or filter field is gone or off is **broken**: it shows what is missing
and yields no result.

### PivotResult (computed, never stored)

```ts
interface PivotResult {
  groups: { key: string; label: string; empty: boolean }[]   // the "No …" group last
  split: { key: string; label: string }[] | null
  cells: number[][]                                          // [group][split or 0]
  total: number
  unit: { format: string; scale: number }                    // e.g. "£{v}m", 1e6; "{v}" for counts
}
```

`pivotBody(result, form)` maps it to a slide/doc body: `chart` → `{ kind: 'bars', categories, series[{ name, values,
mark: 'auto' }], stacking: 'auto', format }`; `table` → columns (row label, split values or the value name, Total when
split), rows, a `total` row; `number` → `{ value: fmt(format, total/scale), caption: pivot.name }`.

## Linked figure (`from`)

On a slide whose template is chart, table or number, and on a doc figure body of those kinds:

```ts
interface LinkedFrom {
  table: string          // roadmap id, same workspace
  pivot: string          // pivot id
  form: 'chart' | 'table' | 'number'
  at: string             // ISO time of the last calculation
  changed?: { label: string; from: string; to: string }[]  // set by a recalculation that changed values; max 12 listed
  more?: number          // how many changes past the 12 listed ("and N more"); only with `changed`
  dropped?: string[]     // marks the last recalculation removed ("the highlight on Seed"); L3 reads it
}
```

`changed`, `more` and `dropped` are cleared together (a caption, title, subtitle or takeaway edit, or Dismiss). Dismissing
L1 or L3 in the Checks panel clears them from the file (a version in the read view, the draft while editing); it is
never a quiet key. Render and checks read the body without `from`: its old figures never count as figures the figure shows.

A figure being linked with no source or footnote gets the table's name as its `source`, once: the maker's own wording
stays, and Recalculate keeps it like every other word.

State transitions:

```text
(unlinked) --link + calculate--> linked
linked --Recalculate, values same--> linked (at updated)
linked --Recalculate, values changed--> linked + changed
linked + changed --edit title/takeaway/subtitle/caption, or dismiss--> linked
linked --Unlink--> (unlinked, figure kept)
linked --source missing--> linked (Recalculate refused, "Source table not found")
```

Merge rules on Recalculate: [contracts/linked-figure.md](./contracts/linked-figure.md).

## Preset

```ts
interface Preset { id: 'blank' | 'roadmap' | 'investors'; label: string; builtins: BuiltinId[]; fields: FieldDef[]; layout: TableLayout }
```

| Preset | Built-ins | Fields | Title | Keys |
|---|---|---|---|---|
| Blank | none | none | Name | hidden |
| Roadmap | all six | none | Title | shown |
| Investor CRM | none | Stage (choice: Intro, Pitched, DD, Term sheet, Committed, Passed), Cheque (number, currency £), Last contact (date), Owner (person), Website (url) | Name | hidden |
