# Agent harness

Reproduces the hybrid-agent test in `docs/research/2026-09-27-hybrid-agent-2/` (report.md there is the baseline) against the v1 app: 30 single requests, 15 surgical edits and one long session per style, driven through `window.__journey`.

```bash
npm run dev                      # in the repo root, with the model keys in .env
cd tests/agent-harness && npm i
node run.mjs --workers=4 && node analyze.mjs   # writes results.json, then report.md
```

## Parity run on the TS engine (2026-09-27)

`report.md` is this run; the baseline is `docs/research/2026-09-27-hybrid-agent-2/report.md` (prototype at 788f4d7). Same pipeline, same number of model calls per turn (66 GLM calls each), prompts 4% longer, outputs 5% longer. Every slide ends fitting, no edit drift, first-write shape 90% in long sessions (baseline 80%).

Three plan bars missed, none from the port:
- **Latency** (new slide p50 18.6 s vs 12.5 s; edit 7.7 s vs 3.1 s): turn time minus model time is ~0 s (new) and ~0.5 s (edit); GLM itself generated 23 tokens/s vs 35 in the baseline, and returned rate-limit errors (19 turns, rerun with 2 workers).
- **Numbers kept 95% vs 98%**: one pitch request (p24) routed to framed cards and dropped its figures; three reruns of p24 and p25 kept every number (Jev picked cards twice, table once).

## Docs over MCP (M5)

`docs-mcp.ts` gives a model only the MCP instructions and tools and has it write three docs (competitor research, a PRD, a legal memo, from `docs.json`) through the real MCP handler, in this process on the in-memory Db: no account, no database. The model is OpenRouter's (`OPENROUTER_API_KEY` in `.env`; `OPENROUTER_MODEL`, default Haiku 5.5, is metered). Judgment checks answer as passes; the run is about the doc tools and the code checks.

```bash
npx vite-node tests/agent-harness/docs-mcp.ts [--only=<id>] [--steps=60]   # from the repo root; writes results-docs.json
```

First run (2026-10-19, Haiku 5.5): all three docs parse and validate with no errors and meet their briefs; 13, 26 and 13 tool calls, 2, 7 and 4 refused writes (character limits and a misplaced `source`, each named by path and fixed on the next call; one `read_slide` on a doc id); `check_doc` returned warnings only and left each doc's text and rev unchanged. The competitor doc was read at full size in the app: summary, revenue chart, scorecard, every figure with its caption and the given source.

## Tables over MCP (tables-pivots User Story 6)

`tables-mcp.ts` runs the same way as `docs-mcp.ts` (in-process MCP handler, in-memory db, OpenRouter's model) as two turns of one session. Turn 1: make an investor CRM with eight funds and chart cheque size by stage in an existing doc. Turn 2: recalculate a board deck that the maker linked to the agent's pivot, after a cheque changed. Code checks the table, rows, pivot, linked figure, recalculation and reply.

```bash
npx vite-node tests/agent-harness/tables-mcp.ts [--steps=60]   # from the repo root; writes results-tables.json
```

First run (2026-12-08, Haiku 5.5): 13 of 13 checks, 17 calls, 1 refused (`deckId` and `docId` both given), 28 s. Rerun after the wording fixes: 13 of 13, 0 refused. Findings in `docs/temp/tables-pivots-mcp.md`.


## Other ways (spec 003, T067)

`alternatives.mjs` loads each content starter alone in the app (dev account), asks for other ways, and scores SC-003 (share of generated ways added; form ways in another template) and lists SC-008 candidates (figures, links or capitalised words not on the original) to read by hand. It needs the models ungated, so it runs against `dev-noquota` (port 5198, no database).

```bash
npm run dev -- --port 5198 --strictPort --mode noquota   # or the dev-noquota entry in .claude/launch.json
cd tests/agent-harness && node alternatives.mjs [--workers=3] [--only=<starter id>,...] [--url=http://localhost:5198/]
```

First run (2026-12-09, Haiku 5.5): 66 of 84 ways added (79%), form ways 37/37 in another template, 2 invented figures. After the figures check and the shortening fix: 43 of 54 on 20 slides (credits ran out). Details in `docs/temp/alternatives-T067.md`. A rerun resumes from `results-alternatives.json`: move it aside first for a fresh run.
