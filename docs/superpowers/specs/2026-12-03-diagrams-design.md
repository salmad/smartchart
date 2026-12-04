# Diagrams: the agent draws, code themes and measures

Date: 2026-12-03 · Status: draft for approval

## Intent

Occam cannot draw diagrams yet. The only diagram is the `flow` (`src/engine/components/flow.ts`): 2–5 tiers of boxes,
top to bottom, a fixed chevron between tiers, beside a table only. It has no groups, no named links, no link labels,
no sideways or two-way arrows and no legend, so an architecture picture like "decisioning → credit management system
↔ ledger", a workflow in lanes, or a driver tree cannot be made.

The owner wants diagrams that consulting and pitch users would put in front of a partner or a board: boxes inside
boxes, colour-coded groups, clean right-angled connectors with labels, a legend, and never an overlap. The reference
standard is a McKinsey exhibit: aligned grids, one strong colour plus greys, few arrows, labels on the line.

## Decision (owner, 2026-12-03)

The agent writes the diagram itself as SVG. Strong models (assume Opus) draw these well from a page of rules: four
target examples were drawn that way in the design conversation and accepted as the bar. Code does only the two jobs
a model cannot do by looking at its own output: **theme** the drawing (a closed set of class names styled by
`components.css`) and **measure** it (checks in the browser that warn, never fix).

This follows the thin-harness rule: no layout engine, no per-type layout code, no presets.

**Who draws (owner, 2026-12-03):** most use is through MCP with Opus. The in-app chat on Haiku is for testing, so
no model routing or cost change is part of this work. Haiku drawing worse diagrams is expected; the checks tell it
what to fix.

## Goals

- Any concept that is boxes, groups and links can be drawn: layered architecture, workflow in lanes, driver or issue
  tree, process inside a group with inputs and a feedback loop, hub, framework.
- One diagram renders correctly in both styles (consulting, pitch), both themes (Ink, Paper), on a slide and in a doc.
- Overlaps, text running out of its box, arrows through boxes and anything outside the frame are caught and reported
  to the agent like any other slide check.
- People can edit a label in place.

## Non-goals

- A diagram layout engine, auto-routing, ELK/dagre/Mermaid.
- Dragging boxes by hand. Moving or adding boxes goes through the agent.
- Free illustration (icons, pictures, curves, gradients). Diagrams are schematics.
- Data charts. Those stay in charts.

## Anti-goals (a failure even if it works)

- Diagrams that each look different: raw colours, fonts or stroke widths chosen by the model.
- Code that silently moves or resizes what the agent drew.
- A second, parallel diagram component next to the flow. The flow goes; diagrams replace it.

## Approaches considered

1. **Mermaid/D2 with auto-layout.** Agents already write it. Rejected: the algorithm places boxes, so widths are
   uneven, crossings appear and the look is generic; it cannot be fitted like the rest of a slide.
2. **Fixed diagram kinds** (layers, process, tree, hub), each with its own layout code. Rejected by the owner: you
   cannot stitch boxes together to represent a concept that is not one of the kinds.
3. **A structure language** (boxes, groups, links by id) with code doing placement and an arrow router. Considered
   and recommended at first. Superseded: with strong models it is logic the model makes obsolete.
4. **The agent writes SVG with a closed class vocabulary; code themes and measures. Chosen.**

## The design

### Where diagrams live

- **Slides:** a new template `diagram` (the diagram fills the body; optional caption and takeaway like the other
  exhibits), and a diagram in the side column where a flow sits today (beside a table; `flowSide` becomes
  `diagramSide`, same meaning).
- **Docs:** a new figure kind `diagram`, rendered through `docs/figure.ts` like the other figures.
- **The component** is `src/engine/components/diagram.ts`, shared by both, with its styles in `components.css`.

### The frame

The agent draws in a fixed `viewBox` given per slot, in slide pixels: the full body, the ⅔ main column, the ⅓ side
column, and the doc figure. The frame sizes come from the measured body sizes in `render.ts` (the builder takes them
from there, not from this doc). The renderer sets the `viewBox`; the agent writes only the contents. Docs scale the
frame like any figure (`DOC_SCALE`).

### What the agent may write

Stored as a string field `diagram.svg` (the contents of the `<svg>`, not the element itself).

- **Elements:** `g`, `rect`, `line`, `polyline`, `path`, `circle`, `text`, `tspan`, `title`, `desc`.
- **Attributes:** geometry (`x y width height rx x1 y1 x2 y2 points d cx cy r dx dy`), `class`,
  `text-anchor`, `dominant-baseline`, `transform` (translate only).
- **Classes** (the only way to style):
  - `group`: a titled frame. Its `rect` is the frame; its first `text` is the title.
  - `box`: a box. Its `rect` is the box; its `text`s are its title and line.
  - `tone-focus`, `tone-2`, `tone-3` on a group or box: colour from the deck's palette (the colour allocator's focus
    colour, then two quiet companions). No tone is neutral grey. *Builder's call:* exact companion colours, checked
    against `colours.ts` contrast rules.
  - `title`, `line` on a `text`: the two text sizes and weights.
  - `link` on a `line`/`polyline`/`path`: an arrow. `link both` is two-way, `link plain` has no head,
    `link dashed` is dashed. Arrowheads come from markers the renderer injects; CSS sets `marker-end`/`marker-start`.
  - `label` on a `text`: a link label or a free annotation.
  - `op` on a `text`: an operator (− × + ÷) at a branch.
  - `legend` on a `g`: the legend; its swatches carry the tone classes they explain.
  - `lane` on a `g`: a lane, a hairline row with its name (a `text` with `label`) at the left (example 2).
- **Rejected:** anything else. `style`, `fill`, `stroke`, `font-*`, `filter`, `href`, `on*`, `foreignObject`,
  `image`, `script`, gradients, unknown classes. Rejection is a validation error the agent sees and fixes, never a
  silent strip. This allowlist is also the security boundary: the SVG is inserted into the page, so the validator
  runs on every write (agent, MCP, editor) and again before render.

### How it looks

`components.css` styles every class from the theme's tokens: hairline strokes, the slide's font, two text sizes,
radii and the tone fills, for consulting and pitch, Ink and Paper. Text sizes are fixed per style and slot, and the
guide tells the agent the size it is drawing with so it can work out widths.

### What code checks (warnings to the agent, measured in the browser)

Run with the slide fit checks (`slides/lints.ts`) and the doc figure checks, on the rendered SVG via `getBBox`:

1. A `text` runs past its box's or group's `rect` (with the inner padding).
2. Two boxes overlap, or a box crosses its group's edge. Nesting (a box inside a group) is allowed.
3. A `link` crosses the interior of a box or group it does not start or end on, or crosses a `label`.
4. A `label` overlaps another label, a box or a link it does not belong to.
5. Anything outside the frame.
6. More tones than the legend explains, or a legend that is missing when two or more tones are used.
7. Density: more than about 12 boxes or 8 links (*builder's call:* tune on the target examples).

Each message names the element by its text ("box 'Credit execution': text runs 18px past its right edge") so the
agent can find it. Checks never rewrite the SVG.

**Writers without a browser** (MCP, `tools/write.ts`, which measure with `estimate()`): checks 2, 3 (box and link
geometry), 5 and 6 need no browser, because every rect, line and path carries its coordinates. They run on the
parsed SVG on the server, so an MCP agent sees overlaps and crossings on its own write. Checks 1 and 4 (text width)
use `estimate()`'s per-style character widths on the server and the browser's `getBBox` when the deck or doc is
open, the same split slides already have. *My call, 2026-12-03.*

### Editing

A `text` with the class `title`, `line` or `label` is editable in place, like other slide text. The edit changes
only that text node in `diagram.svg`. If the new text no longer fits, the fit check warns and the user can ask the
agent to redraw. Moving boxes, adding boxes and links go through the agent.

### The agent's guide

A diagram section in the slide guide and the doc guide (the prompt, not code), holding:

- the frame sizes and text sizes per slot, and how to estimate text width at those sizes;
- the drawing rules that produced the four target examples: size a box from its longest text, 16px+ padding, equal
  heights for boxes of one kind, right-angled links that stop at box edges and never cross a box, labels in clear
  space beside the line, one direction of flow, no rings for cycles (a return link instead);
- the patterns as guidance, not templates: layers (stacked groups with labelled hand-offs), lanes (one row per owner,
  steps in columns), trees (left to right, operators at branches), process inside a group with inputs and feedback,
  hub;
- colour: neutral by default, the focus tone for the point of the slide, at most two more tones and a legend;
- the class vocabulary and the rejection list.

### Replacing the flow

`flow`, `flowSide`, `FLOW`, `checkFlow`, the flow CSS and `flow.ts` are deleted. The two starter slides that use a
flow (slides 30 and 31 in `starters.json`, both styles) keep their content and get it redrawn as a diagram beside the
table. FUTURE.md item 33 (flows) is closed and replaced by what this design leaves out.

Saved decks that still hold `flow` or `flowSide`: the fields are dropped when the deck loads, with no migration and
no error. Old decks don't need preserving, and superseded code is deleted outright (owner's standing rules).
*My call.*

### Routing

`diagram` joins the template set Jev routes between (`agent/pre.ts`), with a routing line: "how parts connect or a
process runs: an architecture, a workflow, a driver tree, a framework". The routing evaluation is rerun with
diagram requests added. *My call:* the owner wants diagrams as a first-class thing, not only on request.

### Other render paths

The presenter view and doc export (HTML from the mounted page with its stylesheets; PDF via print) reuse the
rendered DOM, so class-based theming and injected markers carry over. The doc's Markdown export stores `diagram.svg`
as figure data like any other figure body.

### Starters

The four target examples (saved in `2026-12-03-diagrams-examples.md`, with notes on mapping them to Occam's classes)
become starter content in `starters.json`, rewritten for the
gallery's company: a layered architecture, a workflow in lanes, a driver tree, a process inside a group with a
feedback link. They are the review page's diagram set.

## Constraints

- Examples and the gallery come only from `starters.json`.
- Slides use `slides.css` and `components.css` unchanged by app chrome; `doc.css` never reaches inside the figure.
- No `any`, no inline styles (the SVG carries no `style` either).
- Checks warn, never rewrite.

## Left to the builder

- Frame sizes per slot, taken from the measured layout.
- Tone colours beyond focus, and their contrast.
- Density limits, tuned on the target examples.
- How an in-place text edit addresses a text node (an index or a generated `data-path`).
- Whether the side-column diagram also sits beside a chart (today the chart card is at its token budget).
