# Implementation Plan: Deck names and the phone layout

**Branch**: `004-names-and-phone` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

## Summary

The in-app agent gets one small tool, `name_deck`, and one rule in its prompt: name an unnamed deck in 2–5 words when it makes slides, rename only on request. Code only stores the name (thin harness). The empty deck's button word follows the input's length. Three phone fixes are CSS and one start-state rule.

## Technical Context

React 18 + TypeScript strict, Tailwind, vitest, Playwright. No new dependencies, no storage change: `deck.name` already exists and saves.

## Design

### Deck names (US1, FR-001–004)
- `AgentDeck.name` (string | null) carries the deck's name into the turn; `stateBlock` shows `Name: … ` or `Name: (none)` so the agent knows.
- `name_deck({ name })` in `agent-prompt.ts` FUNCTIONS; the tool in `agent.ts` trims to 60 characters, refuses empty, sets `deck.name`, calls `onChange`. It counts with edit/patch as a step that may finish a sure turn, so naming costs no extra model call.
- Prompt (How you work): when the deck state says `Name: (none)` and you make slides, call name_deck in the same step as your first slide write: 2–5 plain words naming the subject (company, project, topic), never the point. A named deck is renamed only when the user asks in this message.
- `turn.ts`: `adeck.name = start.name`; `sync` dispatches `{ name }` when the agent changed it.
- Fallback `deckName()` unchanged (FR-004).

### Button word (US2, FR-005)
- `Composer`: in start mode, "Make a deck" when any file is ready or the text is over 600 characters; else "Make a slide". The old "Make slides" (2+ files) folds into "Make a deck".

### Phone (US3, FR-006–010)
- `usePanel` gains an optional `transient` media query: when it matches at start, the panel starts closed (saved choice untouched). App passes `(max-width: 900px)` for the sidebar.
- Sidebar: backdrop z-40 and nav z-50 on ≤900px, above the agent sheet (z-20) and the bar.
- Bar: on ≤900px the right group does not shrink below its content (`flex-none`); Edit's and Present's words become `sr-only`.
- Editor checks row: on ≤900px it wraps (`h-auto flex-wrap gap-y-2`) and the alternatives pill takes the full width; in the pill the label truncates and the why hides on ≤900px.

## Testing
- Unit: `name_deck` sets, trims, refuses empty; `stateBlock` shows the name; Composer word rule (pure function).
- Browser (manual, Playwright where cheap): 375×812 and 1440×900 screenshots of the editor with alternatives and with the sidebar saved open.

## Constitution / project rules
- Thin harness: the naming decision is the model's; code stores. Checks warn, never rewrite.
- One app, one set of parts: changes stay in the existing Bar, AppBar, Sidebar, AlternativesBar.
- No inline styles, no `any`.
