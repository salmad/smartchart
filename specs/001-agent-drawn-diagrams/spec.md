# Feature Specification: Agent-drawn diagrams

**Feature Branch**: `001-agent-drawn-diagrams`

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "The app doesn't yet draw diagrams and boxes properly. Choose the most appropriate
language to describe a diagram so that agents can build them beautifully without overlaps: flows, connectors,
beautiful arrows, a legend. Good at showing a workflow, colour coding it, different components, boxes around them,
so that a layered credit-architecture screenshot can be covered. Inspiration: McKinsey's connected-box exhibits."
Decided in conversation: the agent draws the diagram itself; Occam themes and measures it; strong models (Opus over
MCP) are the main writers. Background: `docs/superpowers/specs/2026-12-03-diagrams-design.md`; target examples:
`docs/superpowers/specs/2026-12-03-diagrams-examples.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ask for a diagram slide and get a board-ready one (Priority: P1)

A consultant working with Occam through an agent describes how a system or process fits together ("show how
origination hands proposed terms to the credit management system, which posts to the ledger"). The agent produces a
slide whose diagram shows groups framing related parts, boxes inside them, labelled one-way and two-way arrows, and a
legend explaining the colours, with no overlaps and in the deck's own look.

**Why this priority**: This is the request that cannot be met today and the reason for the feature. Every other
story builds on a diagram existing on a slide.

**Independent Test**: Through the agent, ask for the layered credit architecture from the reference screenshot in a
new consulting deck; the slide shows all parts, links and legend, and the deck's checks report nothing to fix.

**Acceptance Scenarios**:

1. **Given** an empty consulting deck, **When** the user asks for a layered architecture with three groups, eight
   boxes, one labelled hand-off and one two-way link, **Then** a diagram slide appears with every part named,
   every link drawn with its label, and a legend for the colours used.
2. **Given** that slide, **When** the deck switches between the light and dark theme, or between consulting and
   pitch, **Then** the diagram takes the new look with no change to its content.
3. **Given** the agent draws a diagram where an arrow cuts through a box, a label sits on another label, or text
   runs out of its box, **When** the slide is checked, **Then** the check names each problem by the part's own
   words, and the slide content is left exactly as written.
4. **Given** a check problem, **When** the agent redraws, **Then** the problem disappears from the next check.

---

### User Story 2 - Show a workflow, a driver tree, or a process inside a frame (Priority: P1)

The same user needs other connected-box exhibits common in consulting work: a workflow split into lanes by owner, a
driver tree (profit = revenue − costs, and so on), and a process running inside a frame with inputs arriving from
outside and a feedback loop. They can also combine these, for example a process inside one layer of an architecture.

**Why this priority**: The owner rejected a fixed menu of diagram types: any concept made of boxes, frames and links
must be possible. Without this the feature covers one screenshot, not the need.

**Independent Test**: Ask the agent for each of the four reference examples; each is drawn without check problems
and reads as its reference does.

**Acceptance Scenarios**:

1. **Given** a request for a workflow across three owners, **When** the slide is made, **Then** each owner has a
   lane, steps sit in their owner's lane, and arrows run between steps without crossing any step.
2. **Given** a request for a driver tree, **When** the slide is made, **Then** branches meet at clear junctions with
   their operators (−, ×, +) shown, and the lever the title is about is the one highlighted part.
3. **Given** a request for a process inside a frame with a feedback loop, **When** the slide is made, **Then** the
   loop returns to the step it feeds without passing through other parts.

---

### User Story 3 - Fix a label without redrawing (Priority: P2)

A user spots a wrong word in a diagram ("Credit execution" should be "Credit drawdown") and changes it directly on
the slide, or asks the agent to change only that label.

**Why this priority**: Editing text is the most common change; forcing a redraw for a typo would be a regression
from every other slide type.

**Independent Test**: Edit one label on a diagram slide; only that label changes, and if the new text is too long the
check says so.

**Acceptance Scenarios**:

1. **Given** a diagram slide, **When** the user edits a label in place, **Then** only that label changes and every
   part stays where it was.
2. **Given** an edit that makes a label longer than its box, **When** the slide is checked, **Then** the check
   reports the overflow on that label and offers the agent redraw as the fix.

---

### User Story 4 - Put a diagram in a doc (Priority: P2)

A user writing a doc in Occam adds the same kind of diagram as a figure between paragraphs, with a caption.

**Why this priority**: Docs share components with slides; the reference screenshot itself came from a written
document.

**Independent Test**: Add a diagram figure to a doc and read it on a desktop and a phone-width window.

**Acceptance Scenarios**:

1. **Given** a doc, **When** the agent adds a diagram figure with a caption, **Then** it shows at the doc's text
   size and scales to the page width without sideways scrolling.
2. **Given** the doc is exported as a web page or printed, **When** opened, **Then** the diagram looks as it did in
   the app.

---

### User Story 5 - Explain how a table's figures are produced (Priority: P3)

A table slide that today shows a stack of boxes beside the table ("how teams are scored") shows a diagram beside it
instead, saying the same thing.

**Why this priority**: It replaces the existing, more limited stacked-boxes feature so there is one way to draw
boxes, not two.

**Independent Test**: Open the gallery's "table with a diagram" slide in both styles: the side diagram reads clearly
and the slide has no check problems.

**Acceptance Scenarios**:

1. **Given** a table slide, **When** the agent adds a side diagram, **Then** it sits in the side column and fits it.
2. **Given** a deck saved before this feature with the old stacked boxes, **When** it is opened, **Then** it opens
   without errors and the old boxes are no longer shown.

---

### Edge Cases

- The agent sends drawing instructions that could run code, load outside content or change the page's look
  directly: the write is refused with a message naming what is not allowed; nothing of it reaches the page.
- The drawing is malformed or empty: the write is refused with a message, never a crash.
- Labels contain characters such as `&`, `<`, quotes: they show exactly as typed and survive editing.
- A diagram drawn for a full slide is moved beside a table: every part outside the smaller area is reported.
- A diagram uses several colours and no legend, or exceeds about 12 boxes or 8 links: a warning asks for a legend or
  a simpler diagram.
- Two diagrams on one page: arrowheads and colours of one never affect the other.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to get a slide whose whole body is a diagram, with an optional caption, takeaway,
  source and footnote like other exhibits.
- **FR-002**: A diagram MUST be able to express: boxes (a title and an optional line of text), frames that group
  boxes or other frames to any depth, lanes, one-way, two-way, plain and dashed links with optional labels,
  operators at branches, free annotations, and a legend.
- **FR-003**: Agents MUST be able to place parts anywhere and link any part to any other; no fixed diagram types
  limit the layout.
- **FR-004**: A diagram's colours, fonts, line weights and arrowheads MUST come from the deck's or doc's style and
  theme, never from the agent; the agent can only choose among neutral, the focus colour and two companion colours.
- **FR-005**: The system MUST refuse any diagram content outside the allowed vocabulary, with a message naming the
  offending part, and MUST never pass the agent's raw drawing to the page.
- **FR-006**: The system MUST report, without changing the diagram: overlapping boxes, a box crossing its frame's
  edge, a link crossing a part it does not start or end on, a label overlapping a part, link or label, text running
  past its box, anything outside the drawing area, colours without a legend, and more than about 12 boxes or 8 links.
- **FR-007**: Each report MUST name the part by its own text so the writer can find it.
- **FR-008**: Overlap, crossing, out-of-area and legend reports MUST be available to agents that write without
  opening the app; text-fit reports MUST be estimated for them and measured exactly when the page is open.
- **FR-009**: Users MUST be able to edit a diagram's labels in place, and agents MUST be able to change one label by
  its position, without moving any part.
- **FR-010**: Docs MUST accept a diagram as a figure with a caption, scaled to the page width.
- **FR-011**: A table slide MUST accept a diagram in its side column, on either side, in place of notes.
- **FR-012**: The old stacked-boxes component MUST be removed; saved content that uses it MUST open without errors,
  with that part dropped.
- **FR-013**: The agent's writing guide MUST explain the drawing area sizes, text sizes, vocabulary, drawing rules
  and the common patterns (layers, lanes, trees, process in a frame, hub), and the template chooser MUST route
  "how parts connect or a process runs" requests to the diagram slide.
- **FR-014**: The gallery MUST include a layered architecture, a workflow in lanes, a driver tree and a process in a
  frame, in both deck styles, plus a doc figure example, all free of check problems.
- **FR-015**: The presenter view and doc exports MUST show diagrams as the app does.

### Key Entities

- **Diagram**: the drawing for one slide body, side column or doc figure; holds parts and links within a drawing
  area of fixed size for its place.
- **Part**: a box, frame or lane; has a position, a size, its texts and an optional colour role.
- **Link**: a connection between parts, made of straight segments; has a kind (one-way, two-way, plain, dashed) and
  an optional label.
- **Check report**: a message about one problem, naming the part by its text.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All four reference examples and the reference screenshot can be produced by an agent with zero check
  problems in both deck styles and both themes.
- **SC-002**: 100% of disallowed drawing content in a test set of hostile and malformed inputs is refused, and none
  of it appears on the page.
- **SC-003**: Every planted layout flaw in a test set (overlap, crossing, label collision, overflow, out of area,
  missing legend) is reported, each naming its part.
- **SC-004**: A label edit changes only that label in 100% of tested edits.
- **SC-005**: Owner review at full size finds no gaps, overflow or collisions on any gallery diagram.
- **SC-006**: A diagram request through the agent goes from request to a check-clean slide within two redraws for the
  reference examples.

## Assumptions

- Most real use is through outside agents on strong models; the in-app chat model is for testing, and its
  diagrams may need more redraws.
- Moving or adding parts by hand (dragging) is out of scope; layout changes go through the agent.
- Curved arrows, pictures and icons inside diagrams are out of scope; diagrams are schematics.
- A side diagram beside a chart is out of scope for now (the chart card has no room in the agent's budget).
- Saved decks using the old stacked boxes need not keep them.
