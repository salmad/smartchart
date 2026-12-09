# Contract: alternatives in the doc file

**Decided (round 4):** the shown alternative is ordinary blocks, so it can be typed into like any other block. A
container wraps those blocks and carries the other alternatives.

````text
```occam:alternatives {#alt_vendors}
{
  "shown": { "id": "a_2", "axis": "form", "label": "Table", "why": "keeps every figure, sorted by price", "by": "Occam", "trigger": "asked", "at": 1796770000000, "warnings": [] },
  "others": [
    { "meta": { "id": "a_1", "axis": "original", "label": "Paragraph", "why": "the block as written", "by": "You", "trigger": "asked", "at": 1796760000000, "warnings": [] },
      "markdown": "Northbeam costs £38k a year …" },
    { "meta": { "id": "a_3", "axis": "form", "label": "Value cards", "why": "…", "by": "Occam", "trigger": "asked", "at": 1796770000000,
                "keeps": { "keeps": "facts", "dropped": ["with support on weekdays"] }, "warnings": [] },
      "markdown": "```occam:cards {#fig_cards}\n{ … }\n```" }
  ]
}
```

```occam:table {#fig_vendors}
{ …the shown table, an ordinary figure… }
```

```occam:end {#alt_vendors}
```
````

## Parsing

- An `occam:alternatives` fence opens a group. Every block up to the matching `occam:end {#same id}` is the shown
  alternative, made of ordinary blocks.
- The fence's JSON holds `shown` (its meta) and `others`. Each other alternative's content is Markdown: prose or figure
  fences, as the file writes them.
- **Malformed input keeps every block:**
  - an opener with no end, or an end with no opener, becomes `raw`, and the blocks between parse as ordinary blocks
  - JSON that won't parse makes the opener `raw`, and the blocks inside stay ordinary
- Groups do not nest. An opener inside a group is `raw`.

## Serializing

- The opener, the shown blocks as usual, then the end marker.
- Round trip: parse(serialize(doc)) equals doc.

## Editing

- **The doc editor:** the group is a container node (content `block+`, attributes = shown meta + others), like a quote
  holds paragraphs. Typing, splitting, adding or deleting blocks inside it changes only the shown alternative.
- **Agents:**
  - The shown blocks keep their normal ids, and `update_block`, `write_doc_text` and friends edit them as usual.
  - `get_doc` marks the group with one line: `<!-- 3 ways: Paragraph · Table (shown) · Value cards -->`.
- **Removal:**
  - Deleting every block of the shown alternative counts as Dismiss: the next alternative is shown.
  - Deleting the group as a whole removes all its alternatives. Undo works as for any edit.
- **Switching (↑ ↓):** puts the current blocks into `others` (its Markdown) and the chosen one's Markdown into the
  container. It is one edit, so Undo reverses it.

## Readers and history

- `render` and `mountDoc` draw the shown blocks. The markers draw nothing.
- `selectShown(text)` drops the opener and end lines. Share links and the Markdown export use it.
- `docTree` hashes the opener (with its others) and the shown blocks like any blocks, so history and restore include
  the alternatives.
