# Research: Versions of a slide or doc block

Decisions behind [plan.md](./plan.md). The owner settled the clarifications in rounds 1–3 ([spec.md](./spec.md)). The
code facts below come from reading the repo on 2026-12-09.

Naming: the app, the tools and the code all say **alternatives** (`alts` and `Alternatives` in code) and "k of N". Code and
tools use that name because "versions" already means page history (`versions.ts`, `list_versions`, the Versions panel).

## R1. Where a slide's alternatives live

- **Decision:** on the deck item, beside the slide. `item.slide` stays the selected alternative. A new
  `item.alts?: Alts` holds the others and the labels:
  - `shown`: the selected one's meta
  - `others`: `[{ meta, slide }]` for the rest
- **Switching** swaps `item.slide` with one of `others`, together with its meta.
- **Rationale:**
  - **Free for every reader.** `deckOf` (src/app/state.ts:143-147) and `publicDeck` (api/_lib/share.ts:12-17) already map
    `items → i.slide`. Present, presenter, PDF, the viewer page and share links therefore show only the selected
    alternative with no new code. A viewer never receives the others in rendered output.
  - **Edits touch only what is shown.** A hand or agent edit changes `item.slide`, which is the selected alternative. The
    others stay as they were (spec edge case).
  - **The item is already saved whole.** `deckBody` and `toSaved` keep it, so storage needs no new column.
- **Changes needed:**
  - `mergeDecks`'s `same()` (src/app/store.ts:170) must compare `slide` and `alts`.
  - The MCP projection `docFromData` / `dataFromDoc` (src/engine/tools/doc.ts:17-28) must carry `alts` on `DocSlide`.
    Today `dataFromDoc` rebuilds items and would drop them.
  - `treeOf` must hash `alts` too (R3).
- **Alternatives considered:** a separate `decks.alternatives` jsonb column. It is cleaner to hide, but history, Undo,
  merge and live updates would each need their own work to include it (owner, round 3: 2A).

## R2. Where a doc block's alternatives live

- **Decision (rounds 3 and 4):** in the doc's text, the same way slides work.
  - The shown alternative stays as ordinary blocks.
  - An `occam:alternatives {#id}` fence opens a group: its JSON holds the shown meta plus the others, as Markdown.
  - An `occam:end {#id}` closes the group.
  - In the editor the group is a container node, like a quote, so the shown blocks can be typed into as usual.
  - Full contract: [contracts/doc-format.md](./contracts/doc-format.md).
- **Rationale:**
  - **History needs nothing new.** History hashes parsed blocks (`docTree`).
  - **Live updates need nothing new.** They bump `rev`, and the 15-second poll is in `useDocLive.ts`.
  - **Agents need nothing new.** They read through `parseDoc` and edit the shown blocks with the normal tools.
  - **The anchor is stable.** The group has a fixed `{#id}`; a text block's own id is a hash of its words (ops.ts:18-26),
    so a store kept outside the text comes loose on any edit.
- **Readers:**
  - `render` and `mountDoc` draw the shown blocks.
  - The share API and the Markdown export send the stored text, so they pass it through `selectShown`.
  - HTML and PDF render the DOM, so they are already fine.
- **Owner's correction (round 4):** an earlier draft packed the shown blocks inside the JSON, which made them
  impossible to type into. Storing the next alternative costs the same as storing the next block, so the shown one stays
  ordinary blocks.
- **Alternatives considered:** a sidecar jsonb, as proposals use today. Its anchor is fragile and it sits outside
  history and live updates.

## R3. History and Undo include alternatives

- **Decision:** a deck blob is `item.slide` when the item has no alternatives, as today, so existing hashes don't
  change. When it has them, the blob is `{ slide, alts }`.
  - `treeOf` hashes whichever applies.
  - `slidesOf` and `itemsOf` (src/app/versions.ts:11-18) read both shapes back into items.
  - MCP `restore_version` does the same.
- **Diffs:** `diffTrees` then counts an alternatives change as a slide change, so the Versions panel marks it.
- **Undo:** after Keep or Dismiss, Undo restores the version before, which brings the alternatives back (FR-007).
- **Docs:** need nothing new (R2).
- **Alternatives considered:** a third hash column in `Tree.slides`. It would add schema churn for no gain.

## R4. Decks pick up agent changes while open

- **Today:** `syncLiveDeck` (src/app/live.ts) runs only after a stale save (409) or a cache open. Decks never poll.
- **Decision (owner, round 3: 1A):** `useLiveDeck` polls `repo.rev(id)` every 12 seconds while the tab is visible and the
  deck is open, and calls the existing `syncLiveDeck`. That function already:
  - skips while a turn runs or a slide is being edited by hand (`locked`)
  - merges by slide id
  - reports which slides changed and who changed them
- **Scope:** the poll benefits every agent edit, not only alternatives. Its cost is one small `rev` read per open deck
  every 12 seconds, on the same path docs use every 15 seconds.
- **Alternatives considered:** push through SSE or websockets, which Vercel functions don't fit; and checking on focus
  only, which misses an agent working while the maker watches.

## R5. Generating alternatives in the app

- **Decision:** `src/engine/agent/alternatives.ts`:
  `makeAlternatives({ slide, style, titles, have, want, probabilities?, jev, agentStep, measure })`.
- **Form:**
  - Runner-up templates come from the given probabilities, or from one Jev call as `suggest_template` makes
    (tools/choice.ts). Keep those with p ≥ 0.15.
  - Leave out the templates already present among the alternatives, and cover, section and agenda. At most 2.
  - One `agentStep` per template, given that template's card and example, with "same message, every figure".
- **Depth:**
  - One `agentStep` on the current template with the style-filtered `CAPABILITIES` text (src/engine/slides/capabilities.ts).
  - The prompt has the model write the fuller version, or the spare one if the slide is already full, keeping every
    figure and inventing nothing.
- **Validation:**
  - Every candidate runs through `checkWrite` strict (src/engine/agent/write.ts:19), then at most 2 rounds of the
    existing shorten loop.
  - A candidate that still has issues, or matches an existing alternative by hash, is dropped.
  - The model calls run in parallel; measuring runs one at a time, because the DOM measure is shared.
- **Labels:** code builds them from the axis and the template's menu name ("Big number", "Table", "Chart · fuller",
  "Spare"). The model writes only `why`.
- **Rationale:** about 3 model calls plus at most 1 Jev call per request. It reuses the template cards, validation and
  fitters, so there is no new layout logic (thin harness, configure never design).
- **Docs:** the same function with a doc mode:
  - Form changes between prose and figure kinds. Candidates use the doc tools' parsers and `keepCheck`, moved from
    src/engine/docs/proposals.ts.
  - Depth is "spare": it keeps every figure, name and date and lists what it drops (FR-014).

## R6. The close-call trigger

- **When:** only after `create_slide` for a new slide whose template was classified and not named by the maker
  (agent.ts:120-144), at most once per turn, and never on a several-slides turn.
- **Condition:** p1 − p2 ≤ Δ and p2 ≥ 0.25.
- **Setting Δ:** by a calibration script over `tests/agent-harness/requests.json`, targeting 10–15% of new-slide turns.
  Start at 0.15, and keep the value in `pre.ts` beside `P_ACT`.
- **Running it:** after the reply, in the background. The result arrives as an ordinary save, so Undo still undoes the
  turn's slide.
- **Prompt:** agent-prompt.ts:54 ("if the top two are close, call create_slide again") is replaced, because code now
  makes the runner-up.
- **MCP:** `suggest_template` adds `close: <runner-up>` within Δ.

## R7. MCP surface

- **New tool `add_alternatives`:**
  - Scope: page (deck or doc).
  - Input:
    `{ deckId|docId, slideId | blockIds, request, alternatives: [{ axis, why, slide | markdown | figure }] (1–3) }`.
  - Each candidate goes through `writeSlide` (tools/write.ts:16) or the doc checks. Failures come back with reasons, and
    passes are stored as R1 or R2 describe.
  - The label is set by code. The tool never changes what is selected.
  - Result: `{ added: [{ label, warnings }], dropped: [{ why }], links.edit, next }`.
- **Reads:**
  - `get_deck` and `read_slide` show `alternatives: { count, shown, labels }`.
  - `get_doc` shows the `alternatives` block's selected blocks plus the labels.
- **Removed:** `propose_block`. The registry snapshot (tests/unit/tools-registry.test.ts) is updated on purpose, and the
  guide and change notes say what replaced it (FR-021).
- **Added (round 4):** `choose_alternative { target, altId?, action: show | keep | dismiss, request }`. Its description
  says: only when the user asked. It runs the same pure ops as the editor.

## R8. Removing proposals and Occam's suggestions

- **Delete:**
  - `src/engine/tools/doc-proposals.ts` and `src/engine/docs/proposals.ts` (its `keepCheck` moves to
    `src/engine/alternatives.ts`)
  - `ProposalBar.tsx`, `proposal-preview.ts`, `editor/proposal.ts`, `useDocProposals.ts`
  - `src/engine/agent/propose.ts`, `occamCache.ts`, `suggestionMarks.ts` and `docBlockSuggestionsEnabled`
    (src/app/features.ts)
  - the `docProposal*` port, db and REST methods, and `PROPOSE_ONLY` / `PROPOSE_TOOLS` in doc-agent.ts
  - the proposal props in `CheckList` and `DocChecks`
- **Rewire "Ask Occam to fix" (useDocChecks.ts:48):** a doc-agent mode `fix` gets the normal write tools plus
  `add_alternatives`. The prompt says to write directly and to use alternatives only when the fix rewrites the maker's own
  words (FR-020). Code doesn't decide which (thin harness).
- **Migration:** a one-off script turns each `docs.proposals` item into an `alternatives` block in that doc's text:
  - the original blocks become `blocks` and the proposal becomes `others[0]`
  - each doc is saved once with the version label "Proposals carried over"
- **Dropping the column:** the `proposals` column is dropped in the following deploy, because instances still running
  the old code read it.

## R9. The richer default (Part 2)

- **Measure:** a script in `docs/temp/` counts how often each capability is used per template: notes, marks and
  annotations, logos, icons, a side diagram, cell notes, status labels. It runs on the MCP eval's slides (Claude Code on
  Sonnet with `--occam`; the agent harness's September results predate the capability cards and another model) and on
  `starters.json`. It writes two tables: use where the request's content calls for the option (a fit map written from
  the requests before any run is read), and the per-template rate against the gallery. Source and footnote are not
  counted: raising them would mean inventing sources.
- **Fix:** close the biggest gaps in the `CAPABILITIES` use/avoid text, the template section of `agentSystem`, the
  `exampleFor` picks and the MCP deck guide.
- **Check:** re-run the harness and confirm the check failures (J2/J7, soft checks) don't rise. Review the changed slides
  at full size on the review page, in both styles and both themes.
- **Engine changes:** only where a capability renders wrong, each with a fixture (Fix at the Engine).
- **Code nudges (FR-024):** where code can tell for certain that a fitting option is missing, the write suggests it
  (S6: an icon on each criterion of a table scored in marks, at most 6 criteria); where it is a judgement, a judgment
  check asks (J3: are a table's criteria MECE). Advice only, as every soft check and judgment check is.
