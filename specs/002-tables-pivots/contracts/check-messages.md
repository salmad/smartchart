# Contract: check messages and refusals

Plain words, name the element and the fix (constitution VI). Checks warn; refusals stop a write and change nothing.

## Checks (warnings)

| Id | Where | When | Message |
|---|---|---|---|
| L1 | slide, doc figure | `from.changed` exists | "The figures changed when recalculated: <label old → new>, …. Check the title still holds." (pitch: "the subtitle"; a number slide, which has no title: "the caption"; doc: "the caption and the text around it") |
| L2 | slide, doc figure | a write changed the data of a linked figure (returned by that write, not stored; in the doc editor, compared with what the table last gave it in this session, else the doc as opened) | "Linked to <table> · <pivot>: Recalculate will replace this edit. Unlink to keep it." |
| L3 | slide, doc figure | `from.dropped` exists | "Recalculate removed <the highlight on Seed / the annotation from FY24>: its category is no longer in the data." |

R11 (headline figure on the slide) is unchanged and still fires when a recalculation removes a figure the title names.

## Refusals

| Situation | Message |
|---|---|
| Write to a built-in that is off | "<Sprint> is switched off for this table. Switch it on with set_table builtins first." |
| Delete a field used by a pivot | Allowed; the pivot becomes broken: "<Pivot> uses <Cheque>, which was deleted. Choose another value." |
| Type change that loses values | "<n> values in <Website> are not links. Change them first, or keep the type." |
| Pivot axis on an unsupported column | "<Notes> is text; a pivot groups by a choice, person, checkbox or date column." |
| Pivot value on a non-number | "Sum needs a number column; <Stage> is a choice." |
| Recalculate, source missing | "Source table not found. Unlink to keep the figure as it is." |
| Recalculate, pivot missing | "<Investors> has no pivot <Pipeline by stage> any more. Unlink to keep the figure as it is." |
| Recalculate, form no longer fits | "<Pipeline by stage> now has rows, so it can't fill a single number. Make it a chart or table, or change the pivot." |
| Recalculate across workspaces | "This table is in another workspace; link a table from <workspace>." |
| `from` written directly | "Use recalculate with from to link a figure." |
