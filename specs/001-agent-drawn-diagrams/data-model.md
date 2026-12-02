# Data Model: Agent-drawn diagrams

## Stored

**Diagram** (slide field `diagram`, doc figure body `diagram`)

| Field | Type | Rules |
|---|---|---|
| `svg` | string | Required. SVG *contents* (no `<svg>` element). Must parse under the vocabulary ([contracts/diagram-vocabulary.md](./contracts/diagram-vocabulary.md)); otherwise the write is refused at `diagram.svg`. |

**Slide** gains: `template: "diagram"`; `diagram?: Diagram`; `diagramSide?: "left" | "right"` (table only, needs
`diagram`, not with `notes`). Loses: `flow`, `flowSide` (dropped by `upgrade()` on load).

**Doc figure**: `FIGURE_KINDS` gains `"diagram"`; body `{ diagram, caption?, source?, footnote?, takeaway? }`, no notes.

## Derived (never stored)

**Frame**: `{ w, h }` in slide px, from `DIAGRAM_FRAMES[style].full | .side`; the doc uses `full` and scales to width.

**Part** (`Shape`): `kind: box | group | lane`, `rect {x,y,w,h}` (attributes plus translate-only transforms),
`name` (its first text), `parent` (the enclosing group or lane), `tone` (`tone-focus | tone-2 | tone-3 | null`).

**Link**: `points` (polyline vertices from `line`, `polyline` or an `M/L/H/V` path), `both` (two-way), kind classes.

**Label**: estimated rect of a `label` text.

**Editable text**: the `n`-th `text` (document order) with class `title`, `line` or `label`; path `diagram.text[n]`.

**Check report**: one message string, naming the part by its text ([contracts/check-messages.md](./contracts/check-messages.md)).

## Relationships and rules

- A box belongs to the innermost group or lane whose rect contains it; nesting is allowed to any depth.
- A link "touches" the parts within 4 px of its two ends; it may enter the groups containing those parts and must
  not cross any other part's interior.
- Tones used (excluding the legend's own swatches) ≥ 2 → a `legend` group is required.
- Density: ≤ 12 boxes, ≤ 8 links (warning above).
