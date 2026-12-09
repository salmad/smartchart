# Contract: MCP tools

## New: `add_alternatives` (scope: page; annotations: write)

**Description, as agents see it:** "Add 1–3 other ways to show one slide or one run of adjacent doc blocks. Each must
differ in form (another template or figure kind) or depth (fuller, using more of the template's options, or spare); never
reword only. Keep every figure; invent none. Nothing the maker sees as selected changes; they choose in the editor."

**Input:**

```json
{
  "deckId": "…", "slideId": "…",
  "docId": "…", "blockIds": ["…"],
  "request": "the user's words",
  "alternatives": [
    { "axis": "form", "why": "one line", "slide": { "template": "number", "...": "..." } },
    { "axis": "depth", "why": "one line", "markdown": "…" },
    { "axis": "form", "why": "one line", "figure": { "kind": "table", "body": {} } }
  ]
}
```

**Input rules:**
- Pass exactly one target: `deckId` with `slideId`, or `docId` with `blockIds`.
- `alternatives` holds 1 to 3 items.
- On a deck, each alternative is a `slide`. On a doc, each is `markdown` or a `figure`.
- A depth alternative may say `depth: "fuller" | "spare"` (default fuller), so code labels it "<Template> · fuller" or
  "Spare" (added in Phase 2).
- Until Phase 3, a doc target is refused with a fix that says to pass `deckId` and `slideId`.
- On a doc (Phase 3c): `blockIds` are adjacent blocks outside any group, or exactly the blocks a group shows (or the
  group's id), to add to that group. A doc depth way is `spare` only. Each way must keep every figure, name and date
  of the blocks; one that drops any is dropped with what it lost.

**Result:**

```json
{ "added": [{ "id": "a_…", "label": "Big number", "warnings": [] }],
  "dropped": [{ "axis": "form", "why": "R12: …the check's message…" }],
  "alternatives": { "count": 3, "shown": "Chart" },
  "links": { "edit": "…" },
  "next": "Tell the user slide 2 now has 3 ways to show it; they pick in the editor (↑ ↓, Keep)." }
```

**Refusals, as `ToolError` with a fix:**
- more than 4 alternatives in all
- a cover, section or agenda slide
- blocks that are not adjacent
- a target that no longer exists
- every candidate dropped (the reasons are listed)

## Changed reads

- **`get_deck`:** each row gains `alternatives?: { count, shown, labels: string[] }`.
- **`read_slide`:** shows the selected slide plus `alternatives?: [{ id, label, axis, why, by, slide }]`.
- **`get_doc`:** a group reads as its shown blocks, editable with the normal tools, preceded by the line
  `<!-- {#ways} 3 ways: Paragraph (shown) · Table · Cards -->`. The `{#id}` is the group's id, which
  `choose_alternative` takes as `groupId` and `add_alternatives` takes in `blockIds` to add to it. The other ways'
  text is not in the result. Each row in `blocks` for a shown block carries `group: "<id>"`.
- **Doc block ops on a group (Phase 3c):** `after: <a block in a group>` lands inside the group; `after: <group id>`
  lands after it. `move_block` and `delete_block` take a group's id for the whole group. The only block a group shows
  moves only with the group; deleting it drops the group and its other ways, as the editor does.

**Writes to a slide with alternatives:** `update_slide` and `change_template` change the shown alternative only. The
result says so in `next`.

## Changed: `suggest_template`

The result gains `close?: { template, p }` when the runner-up is within Δ of the top pick. The deck guide says: on a
close call, also call `add_alternatives` with the runner-up.

## Removed: `propose_block`

- The registry snapshot changes on purpose.
- The doc guide and change notes say: "propose_block is gone; use add_alternatives to offer other ways to show a block."

## New: `choose_alternative` (round 4)

- **Description, as agents see it:** "Show, keep or dismiss one of a slide's or block's alternatives. Only when the
  user asked you to choose; otherwise leave the choice to them in the editor."
- **Input:** `{ deckId, slideId | docId, groupId, action: "show" | "keep" | "dismiss", altId?, request }`.
  - `altId` is required for show and dismiss.
  - keep keeps the alternative shown now.
- **Effect:** the same pure ops as the editor's ↑ ↓, Keep and Dismiss. Keep records history labelled "Kept: <label>".
- **Result:** `{ alternatives: { count, shown } | null, links.edit }`.
