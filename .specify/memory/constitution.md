<!--
Sync Impact Report
- Version change: template → 1.0.0 (first ratification)
- Principles added: I. Taste Is the Product · II. Configure, Never Design · III. Thin Harness ·
  IV. One Set of Parts · V. Fix at the Engine · VI. Checks Warn, Never Rewrite · VII. Test First, Verify at Full Size
- Sections added: Technology and Content Constraints · Development Workflow · Governance
- Removed sections: none
- Deferred TODOs: none
- Sources: CLAUDE.md, docs/product/PRODUCT_INPUT.md, docs/product/USERS.md, the owner's standing rules
-->
# Occam Constitution

Occam (code name SmartChart; ids keep `smartchart`) lets consultants and founders make slides, docs and roadmaps by
chatting with an agent. The bar is "the Apple of charts and presentations": restrained, precise, premium.
`CLAUDE.md` is the runtime guidance for agents working in this repo; this constitution states the principles it
serves, and wins where the two disagree.

## Core Principles

### I. Taste Is the Product

Every visible output MUST meet a Linear/Revolut-level polish bar: aligned, quiet, consistent across styles
(consulting, pitch) and themes (Ink, Paper). Colour means status or focus; red and green MUST NOT appear in titles
or subtitles unless the user asks. Labels say what the content does; filler words ("key", "main", "important") are
not allowed. Chrome stays silent: an empty value draws nothing and nothing shifts when a bar or panel appears.

Rationale: users pick Occam because its output can go in front of a partner or a board unedited.

### II. Configure, Never Design

The agent supplies content and structure; Occam's components own the look. Agent output MUST be expressed in the
closed vocabularies the engine defines (schema fields, class names, tones), never raw colours, fonts or styles.
Examples and the gallery come only from `src/engine/starters/starters.json`; there is no second example set.

Rationale: beauty is decoded once, in the engine, and every slide inherits it.

### III. Thin Harness

Code is written only where the job is genuinely hard: rendering, measuring, validation, storage, security.
Everything else goes to the prompt or to the user. Models get tools and choose; logic that a stronger model would
make obsolete MUST NOT be built. Superseded code is deleted outright, with no shims or compatibility layers;
old saved decks are not preserved at the cost of new design.

Rationale: models improve every few months; harness code that second-guesses them becomes debt.

### IV. One Set of Parts

One app, one component per part. Before styling anything, the existing component (`components/ui`, then the deck
and doc screens) MUST be found and used unchanged; a part two screens share is one component. Slides use
`slides.css` and `components.css` unchanged; docs use `doc.css` and `components.css`, and `doc.css` never reaches
inside a figure. App chrome never styles slide internals. shadcn is the floor for micro-interactions.

Rationale: consistency comes from removing copies, not policing them.

### V. Fix at the Engine

A flaw seen on one slide or doc MUST be fixed in the renderer, CSS, fitters or allocator so every agent-made page
gets the fix. Hand-patching a single deck's content to hide an engine flaw is not a fix.

Rationale: users never see the gallery slide; they see what the agent makes from it.

### VI. Checks Warn, Never Rewrite

Checks (validation, fit, lints, figure checks) report problems to the writer, agent or human, with a message that
names the element and the fix. They MUST NOT silently change content. A human editor is another writer on the same
path and gets the same checks.

Rationale: silent rewrites destroy trust and hide what the model got wrong.

### VII. Test First, Verify at Full Size

Behaviour changes start with a failing test (vitest for the engine, Playwright for the app and review page).
Every new or changed slide MUST be rendered and checked individually at full size, in both styles and both themes,
for gaps, overflow and collisions before it is called done. Results are reported faithfully: a failing test or a
skipped check is said plainly.

Rationale: layout bugs only show at real size; a passing unit test is not a slide that looks right.

## Technology and Content Constraints

- Stack: React 18 + TypeScript (strict), Vite, Tailwind + shadcn/ui, lucide, vitest, Playwright; Vercel functions
  in `api/` (web `Request`/`Response`; keys stay server-side). Vite stays until after the MVP.
- No `any`, no inline styles. A file is split when it does two jobs, not at a line count.
- Agent-supplied markup reaching the page MUST pass an allowlist and be re-serialized; raw model text is never
  inserted as HTML or SVG.
- Product name in user- and agent-facing text is Occam; emails come from "Sam from Occam".
- AI: the main model goes through `api/glm.ts`; Jev handles routing and closed-set decisions. Most real use is
  over MCP with strong models; the in-app chat model is for testing.
- Archived templates leave every model-facing list (router, prompt, enums, errors).

## Development Workflow

- Unclear requests, removing anything not named, and template changes: stop and ask with numbered options.
- Features go spec → plan → tasks → implement → converge. Specs live in `docs/superpowers/specs/` (or the Spec Kit
  feature folder when Spec Kit is used); scratch notes in `docs/temp/` (gitignored).
- Plans are executed inline by the session model, stopping at task boundaries for the owner.
- Commit and push only when the owner asks; branch first when on `main`.
- Design critiques are logged in `docs/temp/apple-bar-review.md`. Agreed but unscheduled ideas go in
  `docs/product/FUTURE.md`.

## Governance

This constitution supersedes other practice documents where they conflict; `CLAUDE.md` carries the day-to-day
detail and must stay consistent with it. Amendments are proposed in a change to this file, approved by the owner,
and versioned semantically: MAJOR for removing or redefining a principle, MINOR for adding one or materially
expanding guidance, PATCH for wording. Every spec and plan states how it complies with the principles above, and
any violation is justified in the plan's complexity notes or rejected.

**Version**: 1.0.0 | **Ratified**: 2026-12-03 | **Last Amended**: 2026-12-03
