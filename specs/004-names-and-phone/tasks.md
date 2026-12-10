# Tasks: Deck names and the phone layout

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 1: US1 Deck names (P1)
- [x] T001 [US1] Add `name` to `AgentDeck` and `Name:` to `stateBlock` in src/engine/agent/agent-prompt.ts and src/engine/agent/agent.ts
- [x] T002 [US1] Add the `name_deck` tool definition (agent-prompt.ts) and its implementation (agent.ts); let it finish a sure turn alongside edit/patch
- [x] T003 [US1] Add the naming rule to the agent's system prompt (How you work)
- [x] T004 [US1] Carry the name in and out of the turn in src/app/turn.ts
- [x] T005 [P] [US1] Unit tests for name_deck and stateBlock in tests/unit

## Phase 2: US2 Button word (P2)
- [x] T006 [US2] "Make a deck" / "Make a slide" rule in src/app/components/Composer.tsx, with a unit test

## Phase 3: US3 Phone layout (P1)
- [x] T007 [P] [US3] Sidebar starts closed on ≤900px: `usePanel` transient query (src/app/panel.ts, src/app/App.tsx)
- [x] T008 [P] [US3] Sidebar backdrop and nav above the agent sheet on ≤900px (src/app/components/sidebar/Sidebar.tsx)
- [x] T009 [P] [US3] Deck bar: right group keeps its size, Edit and Present icon-only on ≤900px (src/app/components/AppBar.tsx, src/app/components/Bar.tsx)
- [x] T010 [P] [US3] Checks row wraps and the alternatives pill fits on ≤900px (src/app/components/Editor.tsx, src/app/components/AlternativesBar.tsx)

## Phase 4: Verify and ship
- [x] T011 npm run build, lint, test; browser check at 375×812 and 1440×900; append to docs/temp/apple-bar-review.md
- [ ] T012 PR, merge to main (Vercel deploys main), check production

## Notes (2026-12-11)
- T003: the prompt rule alone did not get a live call to name_deck (Haiku 5.5, one run). The reminder now also rides on create_slide's result while the deck is unnamed; the next live run named the deck "Harbor Health wait times" and a second turn kept it.
- T011: build passes; lint shows the 12 problems main already has; unit 2417 passed; browser 364 passed, 4 failed that fail on main too (docs.spec:102, roadmap-gantt.spec:208 and :245, settings-menu.spec:86).
- SC-001 checked on 1 live deck, not 5.
