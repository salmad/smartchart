# Quickstart: validate agent-drawn diagrams

## Prerequisites

`npm install`; `.env` as for `npm run dev`; the local Occam MCP connected to the agent.

## Automated

```bash
npm run build && npm run lint && npm test && npm run test:browser
```

Expected: all pass, including `tests/unit/diagram-*.test.ts` and `tests/browser/diagrams.spec.ts`.

## Review page

```bash
npm run dev
```

Open `/src/dev/review.html?only=<i>&full=1` for each diagram starter and the table-with-diagram starter, in both
styles and with `?theme=paper`. Expected: no fit issues or lints; no gaps, overflow or crossings by eye.

## Through the agent (MCP)

1. `get_guide` (consulting), then `create_slide` with `template: "diagram"` drawing the reference credit
   architecture. Expected: applied; `check_slide` clean, or warnings naming parts that clear after a redraw
   (SC-001, SC-006).
2. `create_slide` with `diagram.svg` containing `<script>` or `style="…"`. Expected: refused with the vocabulary
   error ([contracts/diagram-vocabulary.md](./contracts/diagram-vocabulary.md)) (SC-002).
3. `update_slide` `{ "diagram.text[0]": "a much longer group title than fits" }`. Expected: applied; a text-fit
   warning; nothing else moved (SC-004).
4. `create_block` on a doc with `figure: { kind: "diagram", body: … }`. Expected: renders at desktop and 600 px
   width without sideways scroll.
5. Presenter view and doc HTML export show the diagram themed (FR-015).
