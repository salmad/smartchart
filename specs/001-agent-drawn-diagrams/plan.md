# Implementation Plan: Agent-drawn diagrams

**Branch**: `001-agent-drawn-diagrams` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-agent-drawn-diagrams/spec.md`

## Summary

Agents draw diagrams as SVG contents in a fixed frame per slot (full slide body, table side column, doc figure),
using a closed class vocabulary (`group box lane link label op legend` + tones). Occam parses the SVG with an
allowlist parser, re-serializes it (raw agent text never reaches the page), themes it from `components.css`, and
checks it: coordinate checks (overlap, crossing, out of frame, legend, density) on the server and text-fit checks
in the browser via `getBBox`. Checks warn, never rewrite. The old `flow` component is deleted. Decisions and
alternatives: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript (strict), React 18

**Primary Dependencies**: Vite, Tailwind + shadcn/ui (app chrome only); no new dependencies (the SVG parser is
hand-written for the restricted subset)

**Storage**: Slide JSON and doc files as today; the diagram is one string field `diagram.svg`

**Testing**: vitest (`tests/unit`), Playwright (`tests/browser`, review page at `/src/dev/review.html`)

**Target Platform**: Browser app + Vercel functions (`api/`) + MCP tools (`src/engine/tools`)

**Project Type**: Web application, single repo (`src/engine` framework-free, `src/app` React)

**Performance Goals**: Parse + checks of a 12-box diagram well under a frame (parse and geometry are linear in
element count); no measurable change to deck open time

**Constraints**: No `any`, no inline styles; slides use `slides.css`/`components.css` unchanged; checks warn only;
agent markup must pass an allowlist (constitution: Technology and Content Constraints)

**Scale/Scope**: ≤ 12 boxes and ≤ 8 links per diagram (density warning beyond); 4 new gallery starters × 2 styles,
2 converted starters, 1 doc block starter

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Status |
|---|---|---|
| I. Taste Is the Product | Tokens-only CSS for every class; one focus colour + two companions; legend required with 2+ tones; every starter checked at full size | Pass |
| II. Configure, Never Design | The agent places parts but cannot choose colours, fonts, strokes or styles: closed class vocabulary; gallery only in `starters.json` | Pass (see Complexity: the agent does place coordinates) |
| III. Thin Harness | No layout engine, no router, no per-type presets; code only for parsing/security, theming and measuring; `flow` deleted outright | Pass |
| IV. One Set of Parts | One `diagram.ts` component shared by slides and docs; styles in `components.css`; `doc.css` untouched | Pass |
| V. Fix at the Engine | Problems surface as checks to every writer; fixes to look go in `components.css` | Pass |
| VI. Checks Warn, Never Rewrite | Geometry and text checks are warnings naming the part; invalid vocabulary is a refusal, never a silent strip | Pass |
| VII. Test First, Verify at Full Size | Every task starts with failing tests; Task "Starters" reviews each slide at full size, both styles and themes | Pass |

Post-design re-check (after Phase 1): unchanged, Pass.

## Project Structure

### Documentation (this feature)

```text
specs/001-agent-drawn-diagrams/
├── spec.md
├── plan.md              # this file
├── research.md          # decisions and alternatives
├── data-model.md        # Diagram, Part, Link, Check report
├── quickstart.md        # end-to-end validation
├── contracts/
│   ├── diagram-vocabulary.md   # what an agent may write
│   └── check-messages.md       # what checks report
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
src/engine/components/
├── diagram-svg.ts        # NEW: parse, validate, serialize, setDiagramText
├── diagram-geometry.ts   # NEW: shapes/links/labels from the tree; server-side checks
├── diagram-frames.ts     # NEW: DIAGRAM_FRAMES, DIAGRAM_EM, frameOf
├── diagram.ts            # NEW: diagramHTML (frame, markers, editable text paths)
├── components.css        # Diagram section replaces Flow section
└── flow.ts               # DELETED
src/engine/slides/        # schema.ts (template, side column, checks, upgrade, routing), render.ts, lints.ts, edit.ts
src/engine/agent/patch.ts # diagram.text[i] edits
src/engine/docs/          # types.ts (figure kind), figure.ts, mount.ts
src/engine/tools/guide-text.ts, src/engine/agent/prompt-sections.ts, src/engine/slides/capabilities.ts
src/engine/starters/starters.json
src/app/edit/EditBar.tsx, src/app/components/AddSlide.tsx   # template name and gallery group
tests/unit/diagram-*.test.ts, tests/fixtures/diagrams.ts, tests/browser/diagrams.spec.ts
```

**Structure Decision**: Existing single-repo layout. The engine owns the component (framework-free, shared by
slides and docs); the app only gains the template's display name and gallery group.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| The agent chooses coordinates (II says the agent configures, not designs) | Owner requires free composition of boxes, frames and links; strong models draw these reliably | A layout engine is harness logic that strong models make obsolete (III); fixed diagram types cannot express arbitrary concepts (owner rejected) |
| A hand-written SVG parser | The agent's markup must never reach the page raw (security), and checks need the tree on the server | DOMParser is browser-only; adding an XML dependency for a ten-tag subset is more surface than the parser |
