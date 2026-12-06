# Contract: linked figures

## Where `from` may appear

- A slide with template `chart`, `table` or `number`: `slide.from`.
- A doc figure of kind `chart`, `table` or `number`: inside the figure's JSON body (`{"from": {...}, "chart": {...}}`).
- Nowhere else (not pair halves in this feature). The schema refuses `from` elsewhere: "`from`: only chart, table and
  number figures can be linked to a table."

Shape: `LinkedFrom` in [data-model.md](../data-model.md). `form` must match the template or figure kind.

## Recalculate: what is replaced and what is kept

| Form | Replaced from the pivot | Kept |
|---|---|---|
| chart | `categories`, `series[].name`, `series[].values`, `format` | `kind` if still valid for the data, `stacking` (unless `auto`), series `mark`/`color`/`dashed`/`area` by series name, `highlight` and `annotations` whose category or series still exists, notes, caption, title, subtitle, takeaway, source, footnote, talk |
| table | `columns[].label`, every `rows[].cells` value, the total row | column styling by label (`bars`, `heat`, `focus`, `align`, …), row `focus`/`style` by first-cell label, `key`, caption, words |
| number | `number.value` | `number.caption`, `tone`, words |

Marks dropped because their category or series is gone are listed in the result and in the L1 message.

Refusals (nothing written): the source table is missing or unreadable; the pivot is missing or broken; the form no longer
fits (a number from a pivot with rows or a split; a chart from a pivot with more than 12 split values); the page is in
another workspace than the table; the caller cannot write the page.

## `changed`

After a recalculation, compare the old and new data label by label (category × series, cell by row and column label,
number value). If anything differs, set `from.changed` to the differences (at most 12 listed, then "and N more"), each as
formatted text. If nothing differs, remove `changed` and update `at` only.

Cleared by: a write that changes `title`, `subtitle`, `takeaway`, or the figure's `caption`; or Dismiss (a write that
removes `changed`). Every editor and agent sees it while it is there.

## Editing a linked figure

A write that changes replaced data (above) by hand or by agent is accepted, keeps `from`, and adds the warning
"Linked to <table> · <pivot>: Recalculate will replace this edit. Unlink to keep it." Unlink removes `from` and nothing else.

## Display

Edit mode only: one line under the figure, "From <table> · <pivot> · <date of at>", with Recalculate and Unlink; when the
source is missing, "Source table not found" and Recalculate disabled. Present mode, read view, share links and PDFs show
nothing extra. Rendering ignores `from` entirely.
