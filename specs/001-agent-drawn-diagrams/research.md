# Research: Agent-drawn diagrams

Decisions made in the design conversation of 2026-12-03 (full record: `docs/superpowers/specs/2026-12-03-diagrams-design.md`).

## 1. How a diagram is described

- **Decision**: The agent writes SVG contents with a closed class vocabulary; Occam themes and measures.
- **Rationale**: Strong models (Opus over MCP, the main writers) drew all four target examples cleanly from a page
  of rules. Code is kept for what a model cannot do by looking at its own output: theming and measuring.
- **Alternatives considered**: Mermaid/D2 with auto-layout (generic look, crossings, cannot be fitted like a slide);
  fixed diagram kinds with per-kind layout (cannot stitch boxes into new concepts; rejected by the owner); a structure
  language with code placement and an arrow router (harness logic that strong models make obsolete).

## 2. Who draws

- **Decision**: No model routing change. Most use is MCP with Opus; the in-app chat (Haiku) is for testing.
- **Rationale**: Owner, 2026-12-03.
- **Alternatives considered**: Opus only for diagram turns in-app; moving the whole in-app agent to Opus.

## 3. Safety of agent markup

- **Decision**: Hand-written allowlist parser for ten tags and listed attributes; output is re-serialized from the
  tree; path `d` restricted to absolute `M L H V Z`; `transform` restricted to `translate`.
- **Rationale**: The SVG is inserted into the page; an allowlist on a tiny subset is auditable. Orthogonal-only paths
  match the drawing rules and make crossing checks exact segment tests.
- **Alternatives considered**: DOMParser + sanitizer (browser-only; the server path needs the tree too); a general
  XML library (more surface than the subset needs).

## 4. Checks without a browser

- **Decision**: Overlap, crossing, out-of-frame, legend and density checks run from coordinates on the server; text
  fit is estimated there (`chars × 0.55 × em`) and measured with `getBBox` in the browser.
- **Rationale**: Every rect, line and path carries its coordinates, so geometry needs no layout engine. Text width is
  the only thing that needs the font; this is the same split slides already use (`tools/estimate.ts` vs `lints.ts`).
- **Alternatives considered**: Headless browser on the server (heavy, slow on Vercel); no checks until the deck opens
  (an MCP agent could not fix its own overlaps).

## 5. Colour

- **Decision**: Neutral by default; `tone-focus` (the deck's focus colour) plus `tone-2`, `tone-3` from the heat
  ramp; a legend is required with two or more tones.
- **Rationale**: Constitution I (colour means status or focus) and the McKinsey reference (one strong colour plus
  greys).
- **Alternatives considered**: Free categorical palette (noisy; breaks themes).

## 6. Editing

- **Decision**: Labels are editable in place via a virtual path `diagram.text[i]`; moving parts goes through the agent.
- **Rationale**: Text edits are the common case; dragging boxes would need a layout editor (non-goal).

## 7. The existing flow

- **Decision**: Deleted; the two gallery slides that use it are redrawn as side diagrams; `upgrade()` drops saved
  `flow`/`flowSide`.
- **Rationale**: Constitution III (delete superseded code, no shims) and IV (one set of parts).

## 8. Routing

- **Decision**: `diagram` joins the templates Jev routes between: "how parts connect or a process runs: an
  architecture, a workflow, a driver tree, a framework". The image line drops "a diagram".
- **Rationale**: The owner wants diagrams as a first-class output, not only on request.
