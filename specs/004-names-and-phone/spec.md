# Feature Specification: Deck names and the phone layout

**Feature Branch**: `004-names-and-phone`

**Created**: 2026-12-11

**Status**: Draft

**Input**: Usability fixes from the 2026-12-10 design audit (`docs/temp/apple-bar-review.md`), recommendations 3 and 4: short deck names, "Make a deck" for long input, and a phone layout that never traps or overlaps.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A new deck gets a short name (Priority: P1)

A founder pastes their raise notes into a new deck. Occam writes the first slides and names the deck "Acme Series A", so the sidebar, the bar and the PDF file name read as a name, not as the first slide's 20-word title.

**Why this priority**: Every deck today is named after its first slide's title sentence, cut off in the sidebar and the bar ("SaaS revenue more than qu…"). With more than a few decks the maker cannot tell them apart.

**Independent Test**: Start a new deck, send any request that makes a slide, and check the deck's name in the bar and sidebar is 2–5 words about the subject.

**Acceptance Scenarios**:

1. **Given** a new deck with no name, **When** the agent writes its first slide or slides, **Then** the deck is named in 2–5 plain words naming its subject (company, project or topic), not the slide's point.
2. **Given** a deck the maker has named, **When** the agent writes or changes slides, **Then** the name stays as the maker wrote it.
3. **Given** any deck, **When** the maker asks the agent to rename it ("call this deck Board pack Q4"), **Then** the agent renames it.
4. **Given** a deck the agent did not name (an older deck, or one made from the gallery), **When** it is shown, **Then** its name falls back to the first slide's title as today.

---

### User Story 2 - The start button says what will be made (Priority: P2)

A maker drops a long report into an empty deck. The button reads "Make a deck", because Occam will make the few slides that carry the argument, not one slide.

**Why this priority**: "Make a slide" under a 10-page report tells the maker the wrong thing and makes them doubt the tool.

**Independent Test**: On the empty deck, type a short line (button says "Make a slide"), then attach a file or paste a long text (button says "Make a deck").

**Acceptance Scenarios**:

1. **Given** an empty deck, **When** the message is short and has no file, **Then** the button reads "Make a slide".
2. **Given** an empty deck, **When** a file is attached or the message is long (over 600 characters), **Then** the button reads "Make a deck".
3. **Given** a deck with slides, **When** the maker types, **Then** the button reads "Send" as today.

---

### User Story 3 - The phone layout never traps or overlaps (Priority: P1)

A founder opens their deck on a phone before a meeting. The sidebar is closed, the bar's buttons are all tappable, the row under the slide fits the screen, and if they open the sidebar they can close it again.

**Why this priority**: Today a sidebar left open on a laptop opens over the deck on a phone, covers its own toggle, and a tap outside it lands on the agent panel instead of closing it: the maker is stuck. The bar's buttons overlap the logo and the deck menu, and the alternatives row draws "Two halves" over "Dismiss" and runs off screen.

**Independent Test**: At 375×812, open a deck (with the sidebar saved open on desktop and with alternatives on the slide); check the sidebar is closed, open it and close it with a tap outside, and check nothing in the bar or the row under the slide overlaps or leaves the screen.

**Acceptance Scenarios**:

1. **Given** the sidebar was left open on a wide screen, **When** the app opens on a phone (900px or narrower), **Then** the sidebar starts closed.
2. **Given** the sidebar is open on a phone, **When** the maker taps anywhere outside it (including where the agent panel is), **Then** it closes.
3. **Given** a deck on a phone, **When** the bar is shown, **Then** no two controls overlap; Edit and Present show as icon buttons with their names kept for screen readers.
4. **Given** a slide with alternatives on a phone, **When** the row under the slide is shown, **Then** the checks and the alternatives sit on separate lines, every control is inside the screen, and nothing draws over anything else.
5. **Given** a wide screen (over 900px), **When** any of the above is shown, **Then** it looks and behaves as today.

### Edge Cases

- The agent names the deck while the maker is renaming it by hand: the maker's name wins (a name the maker gave is never overwritten without their request).
- The maker's request already names the deck ("make a board deck called Q4 review"): the agent uses that name.
- The agent fails to name the deck: the fallback (first slide's title) still applies; nothing breaks.
- Rotating a phone to landscape past 900px: the wide layout applies; the sidebar's saved choice is used there.
- An alternatives row while Occam is still finding alternatives: the same wrapping applies.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When the in-app agent writes slides into a deck that has no name, it MUST give the deck a name of 2–5 plain words naming its subject.
- **FR-002**: The agent MUST NOT rename a deck that has a name unless the maker asks it to in this turn.
- **FR-003**: The agent MUST be able to rename the deck when the maker asks.
- **FR-004**: A deck with no name MUST still show the first slide's title as its name (today's fallback).
- **FR-005**: The empty deck's button MUST read "Make a deck" when a file is attached or the message is over 600 characters, and "Make a slide" otherwise.
- **FR-006**: On screens 900px or narrower the sidebar MUST start closed, whatever was saved on a wide screen; the saved choice is kept for wide screens.
- **FR-007**: On screens 900px or narrower an open sidebar MUST close on a tap anywhere outside it; nothing MAY sit above its backdrop.
- **FR-008**: On screens 900px or narrower the deck bar's controls MUST NOT overlap; Edit and Present show as icons with accessible names.
- **FR-009**: On screens 900px or narrower the checks and the alternatives row MUST sit on separate lines and stay inside the screen without overlapping.
- **FR-010**: Wide screens (over 900px) MUST look and behave as before.

### Key Entities

- **Deck name**: the deck's own name, set by the maker or by the agent; empty until one of them sets it. Shown in the bar, the sidebar, the share page and file names.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a run of 5 new decks made from different requests, every deck ends with a name of 2–5 words naming its subject.
- **SC-002**: A maker-named deck keeps its name through 3 agent turns that change slides.
- **SC-003**: At 375×812, a maker with a sidebar saved open can reach the deck and close an opened sidebar in one tap, with no control in the bar or the row under the slide overlapping another or leaving the screen.
- **SC-004**: At 1440×900, the editor looks the same as before (screenshots compared).

## Assumptions

- The agent names the deck (thin harness): code only stores the name; the prompt says when and how to name.
- 600 characters is long enough to mean "material to turn into a deck"; the agent already makes 3–6 slides for files and long material.
- Decks named before this change keep their names; nothing renames old decks.
- MCP agents already rename decks with update_deck; this spec changes the in-app agent and the app only.
- The phone layout keeps its current shape (agent panel as a sheet under the slide); only overlaps and the sidebar trap are fixed.
