# Implementation Plan: Alternatives to a slide or doc block

**Branch**: `003-alternatives` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/003-alternatives/spec.md`, clarified in rounds 1–3. Mock:
https://claude.ai/artifact/GUr9tz5oSF3DgqtcyQmNV8

## Summary

A content slide or a doc block can hold 1 to 4 **alternatives**, with one selected. Everywhere outside the editor shows
only the selected one. In the editor:
- a quiet grey "k of N" marker sits on the slide, the strip tile (drawn as a small stack) and the doc block
- ↑ ↓ step through the alternatives in place, and ← → still move between slides
- **Keep** makes the shown alternative the slide; **Dismiss** removes it

**Where they are stored:**
- **Slides:** on the deck item beside the slide. `item.slide` stays the selected one, so present, PDF, share links and
  viewers see only it with no new code.
- **Docs:** as a container in the doc's text. The shown blocks stay ordinary and editable, and the opener carries the
  others.
- **Both:** they ride on the existing saves, history, Undo and merge. Decks start checking for changes every 12 seconds,
  so an agent's edits show live, alternatives included.

**How they are made:** **Alternatives** comes from the slide toolbar, the block handle, the chat and the new MCP tool
`add_alternatives`. The in-app generator makes form candidates (runner-up templates) and a depth candidate (fuller or
spare). It checks each like a written slide and drops failures. A close call in the chat adds the runner-up after the
reply.

**What it replaces:** doc proposals and Occam's automatic doc suggestions are deleted, and stored proposals are carried
over as alternatives.

**Part 2:** measure how often agent slides use each capability against the gallery, then lift the default through
prompts and cards.

Decisions: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript (strict), React 18

**Primary Dependencies**: Vite, Tailwind + shadcn/ui, lucide, Tiptap (doc editor). No new dependencies.

**Storage**:
- **Decks:** `decks.data` items gain `alts`. Version blobs become `{slide, alts}` when alternatives exist (R3).
- **Docs:** `docs.text` gains the `occam:alternatives` fence (R2).
- **Removed:** `docs.proposals`, after a one-off carry-over, dropped in the following deploy.

**Testing**:
- vitest (`tests/unit`): the model, swap, keep and dismiss, merge, tree hashing, the doc format round trip, the
  generator with stubbed models, the MCP tool, the selected-only projections.
- Playwright (`tests/browser`): the marker, ↑ ↓, Keep, Dismiss, present and share showing the selected alternative,
  viewers, the doc block.
- The agent harness and MCP eval cases.

**Target Platform**: The browser app, Vercel functions (`api/`) and MCP tools (`src/engine/tools`).

**Project Type**: A web application in one repo (`src/engine` framework-free, `src/app` React, `api/` functions).

**Performance Goals**:
- Alternatives shows its alternatives within 30 seconds (SC-001): the model calls run in parallel, and the measuring runs
  one at a time.
- ↑ ↓ swaps in under one frame, with no network call. The selection is saved with the next autosave.
- The live poll costs one `rev` read per open deck every 12 seconds.

**Constraints**:
- No `any`, no inline styles. `slides.css`, `components.css` and `doc.css` are unchanged.
- Nothing shifts when the marker appears.
- Checks warn and never rewrite.
- At most 4 alternatives per slide or block.
- Existing decks keep their version hashes (no alternatives means the blob is unchanged).

**Scale/Scope**: About 25 files touched. 1 new engine module, 1 new agent module, 1 new MCP tool, 1 new UI part.
About 12 files deleted.

## Constitution Check

*GATE: passes before Phase 0. Rechecked after Phase 1: unchanged, Pass.*

| Principle | How this plan complies | Status |
|---|---|---|
| I. Taste Is the Product | A quiet grey marker (round 3), nothing shifts, the stacked tile, ↑ ↓ without clashing with ← →. The room never sees a choice. Every alternative type is reviewed at full size in both styles and themes | Pass |
| II. Configure, Never Design | Alternatives are ordinary slides and blocks written by the agent through templates and figure kinds. Labels come from code, never free text. No layout is generated | Pass |
| III. Thin Harness | Code does only the hard parts: storage, validation, measuring, swapping. The model decides how to make a fuller or other version, and whether a check fix needs alternatives. Proposals are deleted outright, with no shims | Pass |
| IV. One Set of Parts | One `AlternativesBar` and one marker for deck and doc. The strip tile reuses `Tile`/`SlideView`. The doc preview reuses the figure node pattern | Pass |
| V. Fix at the Engine | The model, swap, checks and serialization live in `src/engine`. The app, the in-app agent and MCP all go through them | Pass |
| VI. Checks Warn, Never Rewrite | A failing candidate is dropped with its reason, never silently fixed. A spare doc alternative names what it drops. Nothing changes the selected slide without the maker | Pass |
| VII. Test First, Verify at Full Size | Each task starts with failing tests. The quickstart renders form and depth alternatives at full size in both styles and themes | Pass |

**Note for the owner:** removing `propose_block` breaks a published MCP tool. This was approved on 2026-12-08 and is
announced in the guide and the change notes.

## Project Structure

### Documentation (this feature)

```text
specs/003-alternatives/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/ (mcp-tools.md, ui.md, doc-format.md)
└── tasks.md            # /speckit-tasks
```

### Source Code

```text
src/engine/
├── alternatives.ts              NEW  types, labels, swap / keep / dismiss / add, keepCheck (moved), selectShown for docs
├── versions.ts                  blobs carry {slide, alts}; slidesOf reads both shapes
├── agent/alternatives.ts        NEW  makeAlternatives(): form + depth candidates, validated
├── agent/agent.ts, pre.ts       close-call trigger, Δ, intent "alternatives"; agent-prompt.ts line 54 replaced
├── agent/doc-agent.ts           mode "fix" (writes + add_alternatives) replaces "propose"
├── docs/{types,parse,serialize,render,ops,versions}.ts   the alternatives block
├── tools/alternatives.ts        NEW  add_alternatives, choose_alternative
├── tools/{doc,types,decks,slides,docs,choice,guide-text,index}.ts   alts on DocSlide, reads, suggest_template close
└── DELETED: tools/doc-proposals.ts, docs/proposals.ts, agent/propose.ts
src/app/
├── state.ts, store.ts (Item.alts, same() includes alts), versions.ts (itemsOf reads alts), live.ts (12 s poll)
├── components/AlternativesBar.tsx   NEW  shared pill: ↑ ↓, k of N, label, why, Dismiss, Keep
├── components/{Editor,Strip,Tile,Stage}.tsx   marker, stacked tile, ↑ ↓ keys, Alternatives button
├── components/docs/editor/alternatives.ts   NEW  Tiptap container node (content block+) (replaces editor/proposal.ts)
├── components/docs/{DocEditing,DocScreen,DocChecks,CheckList,BlockHandle,useDocChecks}.tsx
└── DELETED: ProposalBar.tsx, proposal-preview.ts, useDocProposals.ts, occamCache.ts, suggestionMarks.ts, the flag
api/_lib/
├── share.ts                     doc text through selectShown()
├── db.ts, db-docs.ts, docs.ts, deck-service.ts   proposals methods removed; migration script
scripts/ or docs/temp/           carry-over script (one-off), capability-use measure (Part 2)
tests/unit, tests/browser, tests/agent-harness   see quickstart
```

## Phases (each ends shippable)

1. **Engine and slides on demand (US1, US3).**
   - `alternatives.ts`, `Item.alts`, the merge, the tree, the MCP projection.
   - `AlternativesBar`, the marker, the stacked tile, ↑ ↓.
   - Alternatives from the toolbar and the chat, with the `makeAlternatives()` generator.
   - Present, share and PDF show the selected alternative (tests prove it).
2. **Live decks and MCP (US5).** The 12-second deck poll, `add_alternatives`, `choose_alternative`, the reads, the
   guide and change notes, and the eval cases.
3. **Docs (US2) and removing proposals.**
   - The `alternatives` block format and its Tiptap node.
   - Alternatives from the block handle.
   - `selectShown` for share and Markdown.
   - The doc-agent `fix` mode.
   - Carry stored proposals over, then delete the proposal code and Occam's suggestions.
4. **Close calls (US4).** Calibrate Δ, the background runner-up, `suggest_template` close.
5. **Richer default (US6, Part 2).** Measure, fix prompts and cards, re-run the harness, review at full size.

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| Two storage shapes (deck item, doc container) | Each page kind stores content differently: deck items as JSON, docs as text. Both keep the shown alternative as ordinary content | One sidecar store for both is outside history, Undo and live updates, and its doc anchors break on any edit (round 3) |
| Version blobs gain a second shape | Undo after Keep or Dismiss must bring alternatives back (FR-007) | A third hash column changes every existing tree |
| A deck poll | The owner wants agent changes live (round 3); decks have none today | Push needs a socket server, which Vercel functions don't run |
