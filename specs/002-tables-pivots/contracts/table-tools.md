# Contract: the table tools (MCP, REST, in-app agent)

One registry (`src/engine/tools`), group `tables`. Descriptions are one or two lines: what the tool does and when to use
it. Every rule, value format, example and edge case lives in `get_guide("table")`, which the agent reads before its first
table write (FR-033). Every write takes `request` (the user's words), as all Occam writes do.

## Budget (FR-034)

`sum(JSON.stringify(mcpView(t)).length for t in TOOLS where t.group === 'tables') <= 13782`, asserted in
`tests/unit/table-tools-budget.test.ts`. The baseline is the `roadmaps` group measured on 2026-12-05. The guide is not in
the budget (it loads on demand). `INSTRUCTIONS` stays under 2,000 characters.

## Tools

| Tool | Input (shape) | Result |
|---|---|---|
| `list_tables` | `{ workspace? }` | tables: id, name, row count, built-ins, links |
| `create_table` | `{ workspace, name, preset: 'blank' \| 'roadmap' \| 'investors', parent? }` | the table (as `get_table`), `links.edit` |
| `get_table` | `{ table }` | name, built-ins, fields (with formats), layout, pivots (id, name), sprints, counts |
| `list_rows` | `{ table, filter?, limit?, cursor? }` | rows (key, title, values of columns that are on), next cursor |
| `get_row` | `{ table, row }` | row with text, comments, activity |
| `write_rows` | `{ table, action: 'create' \| 'update' \| 'move' \| 'delete' \| 'restore', rows: [...] }` | changed rows by key; refusals per row |
| `set_table` | `{ table, name?, fields?, builtins?, layout?, sprints? }` | the table; refusals name the part |
| `write_row_text` | `{ table, row, text, rev }` | new rev |
| `add_row_comment` | `{ table, row, text, replyTo? }` | the comment |
| `write_pivot` | `{ table, action: 'create' \| 'update' \| 'delete', pivot }` | the pivot and its current result (as `get_pivot`) |
| `get_pivot` | `{ table, pivot }` | the definition, its result as a table body, and `broken` with the reason if broken |
| `recalculate` | `{ deckId \| docId, figure: slide id \| doc figure id, or all, from?: { table, pivot, form } with after (a new one) or figure; a new slide's title?, subtitle? (else the pivot's name; pitch needs a subtitle) }` | per figure: recalculated / unchanged / refused (reason), `changed` lists; `next` carries L1 |

Rows are addressed by key ("INV-3") or id; `create` takes `parent` and `after`. Values use field names or ids; a value of
`null` clears it. Writes to a built-in that is off are refused (contract: check-messages.md).

## Removed (no aliases)

`list_roadmaps`, `create_roadmap`, `get_roadmap`, `list_issues`, `get_issue`, `create_issues`, `update_issue`,
`move_issue`, `delete_issue`, `set_fields`, `set_sprints`, `write_issue_body`, `add_issue_comment`; `get_guide` style
`"roadmap"` becomes `"table"`.

## Linked figures from other tools

`get_deck`, `read_slide` and `get_doc` show `from` on linked figures (table name, pivot name, `at`, `changed`). Writing a
slide or doc figure with `from` but no recalculation is refused: "Use recalculate with from to link a figure."
