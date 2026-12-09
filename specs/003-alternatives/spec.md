# Feature Specification: Alternatives to a slide or doc block

**Feature Branch**: `003-alternatives`

**Created**: 2026-12-09

**Status**: Draft (clarified, rounds 1–4)

**Input**: User description: "Alternatives: one versions engine for slides and doc blocks. Makers can ask for other
versions of a slide or a doc block (prose or figure), see them beside the current one, pick one and discard the rest;
only the chosen one is written and becomes a normal version. Versions differ in form (a different template or figure
kind) and depth (spare vs fuller using the template's capabilities), not rewording. On demand everywhere (slide toolbar,
doc block handle, chat, MCP), plus automatically only when the agent's template choice is a close call (top pick written,
runner-up offered). Replaces doc proposals (propose_block, stored proposals, the proposal bar) and deletes Occam's
automatic doc suggestions on open; MCP propose_block is replaced by propose_alternatives and the break announced. Second
part: a richer default, measuring capability use in agent-made slides against the gallery and lifting it through prompts
and template cards."

The approved plan is `/Users/Salim/.claude/plans/luminous-puzzling-milner-of-4cdf7a91-cf00-41d4-a42e-210c53559502.md`.
The clarifications below supersede it where they differ. The main difference: versions live in the deck, not in a
temporary strip.

## Clarifications

### Session 2026-12-08 (owner, during planning)
- **One engine:** slides and doc blocks share one engine for versions. It replaces doc proposals, which solve the same
  problem.
- **When versions appear:** on demand, and automatically only on a close call. On a close call the top pick is written
  and the runner-up becomes a version.
- **How versions differ:** in **form** (a different template or figure kind) or in **depth** (spare or fuller), never
  in wording alone.
- **What is removed:** Occam's automatic doc suggestions on open. The old proposal tool is replaced and the change is
  announced.

### Session 2026-12-09 (rounds 1 and 2)
- Q: How do versions show while the maker scrolls the deck? → A: In the deck itself. Slide 2 shows its selected version
  with a small "1 of 3" marker, and the maker can switch between 2.v1, 2.v2… in place. The deck keeps one tile per
  slide, so its numbering doesn't change.
- Q: What do Keep and Dismiss do? → A: **Keep** this version makes it the slide, and the other versions go.
  **Dismiss** removes one version and leaves the rest. With one left, the choice is settled.
- Q: What does the room see while a choice is open? → A: Present mode and share links show only the version currently
  selected, with no marker. The room never sees a choice.
- Q: And docs? → A: The same, with blocks: a "1 of 3" marker on the block, switched in place, with Keep and Dismiss.
- Q: Must an agent's versions appear in a page that is already open? → A: Yes. They arrive live, like the agent's
  other changes.
- Q: May a spare doc version drop the maker's words? → A: It may cut filler words. It must keep every figure, name and
  date, and it says what it dropped.
- Q: Should "Ask Occam to fix" in the doc checks give versions? → A: No. It fixes directly, with Undo. It gives
  versions only when the fix would rewrite the maker's own words.
- Q: What is the action called? → A: **Alternatives**, everywhere: the app, the agents' tools and the code (owner, 2026-12-09, replacing "Alternatives"). The history panel keeps the word
  "Versions". The marker reads "1 of 3".
- Q: Which way do versions run? → A: Vertically. ↑ ↓ (and the up and down arrows on the marker) step through a slide's
  or block's versions; ← → still move between slides. The deck strip shows a slide with versions as a small stack.
- Q: Must decks pick up an agent's changes while open? → A: Yes. Decks check for changes every 10–15 seconds while open,
  as docs do, so every agent edit shows live, versions included. (Round 3; until now decks learned of agent edits only on
  the next save or a reload.)
- Q: Where do a slide's versions live? → A: With the slide in the deck, so history, Undo, merging and agent reads include
  them. Every reader that is not the editor sees only the selected version.
- Q: Where do a doc block's versions live? → A: In the doc's own text, as a marked section holding the versions, so
  history and live updates include them. Share links and the Markdown export show only the selected version.

### Session 2026-12-09 (design review, owner)
- Q: Must SC-003 be re-measured on the in-app model (Haiku) after the fixes? → A: No. Haiku is a quick-test path;
  the 20-slide rerun (80%) stands, and the figures and length checks guard every path, MCP included.
- Q: How does a maker ask for alternatives on a slide? → A: An icon button with the agent and Comments in the deck
  bar, key A, not a labelled button beside Edit (contracts/ui.md, Entry points).

### Session 2026-12-09 (Phase 5, owner)
- Q: Which model makes the before and after slides? → A: Claude Code on Sonnet, on the owner's subscription, through
  the app's own MCP (the MCP eval), not the in-app agent on a metered model. The same flags and cases on both sides.
  It reads the same template cards, worked examples and start-plain rule as the in-app agent; the in-app prompt's own
  lines are not measured.
- Q: Is guidance in the prompt enough? → A: No. Where code can tell for certain that a fitting option is missing, a
  suggestion says so on the write (an icon on each criterion when options are scored against at most 6 criteria).
  Where it is a judgement, a judgment check asks (are a table's criteria MECE). Both advise; neither changes the slide.
- Q: p01 never used bullets in cells, even with suggestion S7 on the write: is the fit map wrong there? → A: Yes. Each
  bank has one or two short points, which read as phrases; bullets in one cell among phrases would look out of place.
  Bullets in cells is dropped from p01's fit after the runs were read: the one amendment to the pre-registered map,
  made by the owner on the evidence. No case in the set now calls for bullets in cells, so SC-009 does not measure it.
- Q: May a version show a figure worked out from the original's own figures: a total, a share, an average, or ✗/✓
  counted as 0 and 1? → A: Only a total or a share that code can recompute (T067, after the run). In one table or
  chart, a figure may be the sum of the original's figures above it in its column, left of it in its row, or in the
  series before it, or one of those figures as a share of that sum. It must be exact to the rounding shown. Any other
  figure the original does not show is refused, with the figure and where it is named: averages, ratios, figures
  across forms, and ✗/✓ as numbers. A count or an ordinal of up to 10 in the words ("Step 2", "eight tools" as 8) is
  allowed, but not in the data.
- Q: What colour is the marker? → A: Quiet grey, not gold. The deck should look finished even while a choice is open.
- Q: What are they called in code and tools? → A: **Alternatives** (round 4). "Versions" stays the word for page
  history; the app shows Alternatives and "k of N".
- Q: Can the maker type into a doc block that has alternatives? → A: Yes, as on a slide: the shown alternative is
  ordinary blocks, and an edit changes only it (round 4). Storage holds the shown blocks as normal blocks inside a
  container that carries the others.
- Q: Can an agent choose for the maker? → A: Yes, only when the maker asked: one tool to show, keep or dismiss
  (round 4).
- Q: In what order is it built? → A: Slides first, then live decks and MCP, then docs with proposals removed (round 4).
- Q: How often does a close call offer the runner-up? → A: On about 10–15% of new slides, checked against real
  requests before shipping.

## The idea

Slides are spare by design, so a single answer rarely surprises anyone. The surprise comes from seeing the same point
made in different ways: the same figures as a chart, as one big number, or as a ranked table, and the same slide spare
or fully dressed. The deck holds that choice in plain sight. Scrolling through as the maker, slide 2 says "1 of 3", and
the maker switches between them in place, keeps one, or dismisses the ones that don't work. Occam still gives one
strong default. Versions appear when the maker asks for alternatives, or when Occam itself could not decide.

The goal is the wow in the room (owner, 2026-12-09). Versions are only a means. What counts is that the deck presented
is better than what one try would have given, so success is measured on the deck as presented, not on how many
versions were made.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Alternatives to show a slide (Priority: P1)

A founder's revenue slide is a line chart. They press **Alternatives** on it. A few seconds later slide 2 shows a
"1 of 4" marker; the deck is still 1, 2, 3. Stepping through the marker shows the original, then the same figures as
one big number with its trend, then as a ranked table, then the line chart with its growth marked and notes beside it.
Each shows in place, at full size. They dismiss the table and keep the big number. The marker disappears and the deck
history shows one new version.

**Why this priority**: This is the wow moment the feature exists for, and the deck is where the maker feels it.

**Independent Test**: On any content slide, press Alternatives, step through the versions in place, dismiss one, keep
another. Confirm the deck's slide count never changed, the kept version is the slide, and one history version was
recorded.

**Acceptance Scenarios**:

1. **Given** a content slide in the editor, **When** the maker presses Alternatives, **Then** within 30 seconds the slide
   gains a "1 of N" marker. The current slide is version 1 and up to 3 new versions follow it, each labelled by what
   differs ("Big number", "Table", "Chart · fuller", "Spare").
2. **Given** a slide with versions, **When** the maker steps up or down through them (the marker's arrows, or ↑ ↓), **Then**
   the slide in the strip and on the stage shows that version, in place. The deck's slide count and numbering don't
   change.
3. **Given** a version shown, **When** the maker presses **Keep**, **Then** it becomes the slide, the other versions
   go, the marker disappears, and history records one version labelled "Kept: <label>".
4. **Given** a version shown, **When** the maker presses **Dismiss**, **Then** that version goes and the marker counts
   one fewer. When one version is left, the marker disappears and that version is the slide.
5. **Given** a slide with versions, **When** the maker presses Alternatives again, **Then** new versions join it, up to 4
   in all. Each one differs in form or depth from every version already there.
6. **Given** a slide, **When** the maker types "show me other ways to show this" in the chat, **Then** the selected
   slide gains versions as above, and the chat reply is a single sentence.
7. **Given** any version, **Then** it passes the slide's checks for fit and validity, keeps every figure on the
   original slide, and invents no figure, source, logo or company.

---

### User Story 2 - Alternatives to show a doc block (Priority: P1)

A maker's doc has a paragraph listing five vendors with prices. They choose **Alternatives** from the block's handle.
The block gains a "1 of 4" marker in the margin. Stepping through shows the paragraph, the same facts as a table, as
value cards, and as a tighter paragraph, each in place. They keep the table.

**Why this priority**: This is the same engine and the same promise for docs. It replaces the proposal flow docs have
today, so docs must not lose anything.

**Independent Test**: Make versions of a paragraph and of a figure, step through them in place, dismiss one and keep
one. Confirm the rest of the page never moved except the block itself, and that one history version was recorded.

**Acceptance Scenarios**:

1. **Given** a block in edit mode, **When** the maker picks Alternatives from its handle, **Then** the block gains a
   "1 of N" marker. Stepping through draws each version in the block's place.
2. **Given** a version that changes form (for example a paragraph into a table), **Then** it keeps every word of the
   original, or names what it drops.
3. **Given** a spare version, **Then** it may cut filler words, but keeps every figure, name and date, and names what
   it dropped.
4. **Given** Keep or Dismiss on a block's version, **Then** they behave exactly as on a slide (User Story 1, scenarios
   3 and 4).
5. **Given** a doc check flags a block, **When** the maker asks Occam to fix it, **Then** the fix is written directly,
   with Undo. If the fix would rewrite the maker's own words, it arrives as versions of the block instead.

---

### User Story 3 - The room sees one slide (Priority: P1)

A maker has versions open on two slides and presents the deck. The room sees each slide's selected version, with no
marker and no sign of a choice. A share link reader sees the same.

**Why this priority**: Versions are for the maker. A visible choice in front of the room would undo the polish the
feature exists to add.

**Independent Test**: Open versions on a slide, select version 3, then present and open a share link. Confirm both show
version 3 with no marker.

**Acceptance Scenarios**:

1. **Given** a slide with versions and version k selected, **When** the deck is presented, shared, printed or exported,
   **Then** it shows version k only, with no marker.
2. **Given** a viewer (not an editor), **Then** they never see markers, versions they are not shown, Keep or Dismiss.

---

### User Story 4 - The runner-up on a close call (Priority: P2)

A maker asks the chat for a slide on market share. Occam could show it equally well as a ranked bar chart or a table.
It writes the bar chart as usual. A moment later the slide quietly gains a "1 of 2" marker, and version 2 is the table.

**Why this priority**: It brings versions to the maker at the one moment Occam knows they help, without asking anyone
to choose on every slide.

**Independent Test**: Run the routing on a set of requests and confirm the runner-up is added only on close calls,
about 10–15% of new slides. Confirm the selected version is the top pick, and that Undo still undoes the turn.

**Acceptance Scenarios**:

1. **Given** a chat request for a new slide where Occam's top two templates are close, **When** the turn ends, **Then**
   the top pick is on the deck as version 1, and the runner-up joins as version 2 after the reply, without delaying it.
2. **Given** a request where the maker named the template, where one template clearly wins, or a turn that made several
   slides, **Then** no version is added.

---

### User Story 5 - An agent adds versions over MCP (Priority: P2)

Someone working in Claude Code asks their agent for a couple of alternatives to slide 4. The agent writes two
versions and adds them. Occam checks each one. The maker, who has the deck open, sees slide 4 gain "1 of 3" live, and
steps through them as in User Story 1. A doc block works the same way.

**Why this priority**: Most work comes through connected agents. They need the same way to offer choices instead of
overwriting the maker's slide.

**Independent Test**: Over MCP, add two versions to a slide and to a doc block while the page is open in the editor.
Confirm they appear live, invalid ones are refused with reasons, and the selected version doesn't change.

**Acceptance Scenarios**:

1. **Given** an agent connected over MCP, **When** it adds 1 to 3 versions to a slide or a run of adjacent doc blocks,
   **Then** each is checked. Those that pass join the slide or block, and those that fail come back with the reason.
2. **Given** the page is open in an editor, **Then** the new versions appear live, and the version the maker had
   selected stays selected.
3. **Given** the tool that proposed a single doc change before this feature, **Then** it no longer exists. Agents are
   told about its replacement in the guide and in the change notes.
4. **Given** an agent asked for "another version of slide X", **Then** the guidance leads it to add versions, not to
   change the slide's template directly.
5. **Given** an agent reads a deck or doc, **Then** it sees which slides and blocks have versions, which one is
   selected, and what each one's label says.

---

### User Story 6 - A richer default slide (Priority: P3)

Before this feature, agent-made slides used fewer of their template's options than the gallery slides do: marks on a
chart, notes beside a figure, logos in a table, a diagram beside a table. After it, the single default slide the agent
makes uses the options that fit its content as often as the gallery does, so a first slide looks finished, not bare.

**Why this priority**: Versions help only if each one is good. The default is what most makers see.

**Independent Test**: Count how often each option is used per template in a fixed set of agent-made slides, before and
after, and compare the counts with the gallery. Review the changed slides at full size in both styles.

**Acceptance Scenarios**:

1. **Given** the agent's standard test requests, **When** slides are made before and after the change, **Then** use of
   each fitting option moves toward the gallery's rate. No new check failures appear, and no figure, logo or source is
   invented.
2. **Given** a template option that fails to draw correctly when used, **Then** it is fixed in the slide engine, so
   every slide benefits, not just one deck.

### Edge Cases

- **The maker edits a version by hand or through the chat.** The edit applies to the selected version only; the other
  versions stay as they were.
- **Every candidate fails its checks.** The maker is told that no other way fits, and no marker is added.
- **A candidate would match an existing version.** It is not added.
- **Another request when 4 versions already exist.** It is refused with a reason (dismiss one first).
- **A slide with versions is deleted, moved or duplicated.** All its versions go with it. A duplicate keeps only the
  selected version.
- **Cover, section and agenda slides.** No Alternatives on them, and versions never turn a content slide into one of
  them.
- **Undo after Keep or Dismiss.** It brings the versions back as they were.
- **Version history.** Restoring an older page version restores the versions the page had then.
- **Many slides with versions.** The deck strip makes it easy to see which slides still hold a choice. There is no
  limit per page beyond 4 versions per slide or block.
- **Proposals stored before the change.** Each existing doc proposal becomes version 2 of its block, with the original
  as version 1 and still selected.

## Requirements *(mandatory)*

### Functional Requirements

**Versions in the page**
- **FR-001**: A content slide or a doc block MUST be able to hold 1 to 4 versions. The selected version is the one
  shown everywhere.
- **FR-002**: A slide or block with more than one version MUST show a quiet "k of N" marker in the editor's deck strip,
  on the stage and in the doc margin. The deck's slide count and numbering MUST NOT change, and nothing else on the
  page shifts.
- **FR-003**: The maker MUST be able to switch the selected version in place, by click and by ↑ ↓ (← → stay for slides), from the strip,
  the stage or the block.
- **FR-004**: **Keep** MUST make the shown version the slide or block, remove the others, and record one history
  version. **Dismiss** MUST remove the shown version. When one version remains, the marker MUST disappear.
- **FR-005**: Present mode, share links, print and export MUST show only the selected version, with no marker. Viewers
  MUST NOT see markers or other versions.
- **FR-006**: Versions MUST survive reloads, be the same for every editor, and appear live when an agent or another
  editor adds them.
- **FR-007**: Undo and page history MUST include versions: undoing Keep or Dismiss restores them, and restoring an old
  page version restores its versions.

**Getting alternatives**
- **FR-008**: A maker who can edit MUST be able to ask for **Alternatives** on any content slide (its toolbar or menu),
  any doc block (its handle), or the selected slide or block (the chat, in their own words).
- **FR-009**: An agent connected over MCP MUST be able to add 1 to 3 versions to one slide, or to one run of adjacent
  doc blocks, in one call. Agents reading a page MUST see each slide's or block's versions and which one is selected.
- **FR-010**: Each new version MUST differ from every version already there in **form** (a different template, or for
  docs a different figure kind or a change between prose and figure) or in **depth** (spare, or fuller using more of
  the template's options). A version that differs only in wording MUST NOT be added.
- **FR-011**: Each version MUST carry a short label saying what differs. The label is generated from its form and
  depth, not written freely. Each version also carries a one-line reason.
- **FR-012**: Each version MUST pass the same validity and fit checks as a written slide or block. One that fails is
  not added, and over MCP its reason is returned.
- **FR-013**: A version MUST keep every figure in the original, and MUST NOT invent a figure, source, logo, person or
  company. The one exception is a total, or a part's share of it, that code recomputes from the original's figures in
  the same table or chart, exact to the rounding shown.
- **FR-014**: A doc version that changes form MUST keep every word of the original, or name what it drops. A spare doc
  version MAY cut filler words, but MUST keep every figure, name and date and name what it dropped.

**Close calls**
- **FR-015**: When the in-app agent creates a new slide and its top two template choices are close, the top pick MUST
  be written as version 1, and the runner-up MUST be added as version 2 after the reply.
- **FR-016**: No version MUST be added automatically when the maker named the template, when one template clearly wins,
  or on a turn that made several slides. The threshold MUST be set from real requests so this happens on roughly
  10–15% of new slides.
- **FR-017**: An MCP agent asking Occam to choose a template MUST be told when it was a close call and what the
  runner-up is, so it can add it as a version.

**Replacing proposals**
- **FR-018**: Doc proposals, the proposal bar and the single-change proposal tool MUST be removed and replaced by
  versions. Every stored proposal MUST be carried over as version 2 of its block, with the original selected.
- **FR-019**: Occam's automatic doc suggestions, made whenever an editor opens a doc, MUST be removed, along with their
  feature switch.
- **FR-020**: The doc checks' "ask Occam to fix" MUST write the fix directly, with Undo. It MUST add versions only when
  the fix would rewrite the maker's own words.
- **FR-021**: The removal of the old MCP tool MUST be announced in the agents' guide and the change notes.

**Richer default**
- **FR-022**: How often each template option is used MUST be measured on a fixed set of agent-made slides and compared
  with the gallery, before and after the change. Use is counted where the request's content calls for the option (a
  fit map written from the requests before any run is read), as well as per template against the gallery.
- **FR-023**: Gaps MUST be closed through the agent's guidance and template cards first. The slide engine changes only
  where an option fails to draw correctly, and each such fix comes with a test case.
- **FR-024**: Where code can tell that a fitting option is missing, a write MUST return it as a suggestion; where only
  judgement can tell, a judgment check MUST ask. Suggestions and checks advise; code never applies them. At least: an
  icon on each criterion for a table scored in marks on at most 6 criteria with no icons or logos (S6), and whether a
  consulting table's criteria are MECE (J3).

### Key Entities

- **Versions of a slide or block**: the 1 to 4 versions a slide (or a run of doc blocks) holds, and which one is
  selected. They are stored with the page and take part in its history, so Undo and restore include them.
- **Version**: one way to show the slide or block. It holds:
  - whether it differs in form or depth
  - its label and its reason
  - who made it and when (the maker, a close call, or an agent)
  - its content: a whole slide, a doc figure, or doc text
  - for docs, what it keeps or drops
  - any check warnings

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A maker gets alternatives to a slide or block in one action, and they appear within 30 seconds.
- **SC-002**: Scrolling the deck, the maker can tell which slides hold a choice without opening anything, and the deck
  keeps its slide count.
- **SC-003**: At least 80% of the versions Occam generates pass their checks and are added. At least 90% of form
  versions use a different template or figure kind from the versions already there.
- **SC-004**: Switching versions, Keep and Dismiss each take one action. Keep records exactly one history version.
- **SC-005**: Nobody but an editor ever sees a marker or an unselected version: present mode, share links, print and
  export are all checked.
- **SC-006**: Automatic versions appear on 10–15% of new slides made in the chat, and never on slides where the maker
  named the template.
- **SC-007**: In the agent quality run, 100% of "another version of slide X" requests over MCP add versions rather
  than overwrite the slide.
- **SC-008**: No version invents a figure, source, logo or company. This is checked on the agent quality run.
- **SC-009**: Where a request's content calls for an option, agent-made slides use it in at least half of the runs that
  land on its template (the gallery uses an option wherever it fits). Slides failing their checks do not increase.
- **SC-010**: Every proposal stored before the change is still reviewable as a version after it.
- **SC-011** (the wow in the room): When makers ask for alternatives, they keep a version other than the original on at
  least 40% of those slides. In a blind side-by-side review of presented decks, decks whose makers used versions are
  preferred over the same decks made with one try.

## Assumptions

- A request for alternatives makes about three model calls plus one routing call. This cost is acceptable on demand, and
  on close calls only.
- Versions are a choice between whole slides or blocks. Mixing parts of two versions is out of scope.
- Docs get versions on demand only in this release. There is no close-call routing for doc figures yet.
- Chat replies stay plain text. The marker in the page is where versions show.
- The removal of the old MCP tool is acceptable to the owner, who decided it on 2026-12-08.
- Old saved decks and docs need no other migration beyond carrying over stored proposals.
