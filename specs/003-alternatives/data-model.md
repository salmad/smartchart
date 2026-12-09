# Data model: alternatives

All types live in `src/engine/alternatives.ts`, which has no framework code. Decisions are in [research.md](./research.md).

## Meta (one alternative's label)

| Field | Type | Rule |
|---|---|---|
| `id` | string | `a_` plus a random id. Unique within the slide or block. |
| `axis` | `'original' \| 'form' \| 'depth'` | `original` is the slide or block as it was before any alternative was made. |
| `label` | string ≤ 40 | Set by code: the template's menu name for `form` (or the figure kind and "Paragraph" in docs); for `depth`, "<name> · fuller" or "Spare". The original gets the template's name. |
| `why` | string ≤ 120 | Written by the model or the agent. One line. |
| `by` | string | "You", "Occam" or the agent client's name. |
| `trigger` | `'asked' \| 'close_call' \| 'agent'` | |
| `at` | number | Epoch milliseconds. |
| `keeps?` | `{ keeps: 'all' \| 'facts' \| 'drops'; dropped: string[] }` | Docs only, from `keepCheck`. |
| `warnings` | string[] | Check warnings at the time it was added. Shown in the bar and never acted on. |

## Slide alternatives (on the deck item)

```ts
interface Alts { shown: Meta; others: { meta: Meta; slide: Slide }[] }   // 1 ≤ others.length ≤ 3
interface Item { id; slide /* the shown alternative */; status; errors; warnings; checks; alts?: Alts }
interface DocSlide { id; slide; issues; warnings; checks; alts?: Alts }   // MCP projection carries it
```

- **Invariants:**
  - `alts` is absent when there is only one alternative. The marker shows N = `others.length + 1`.
  - Every `others[i].slide` passed `checkWrite`/`writeSlide` when it was added.
  - No two alternatives share a slide hash.
  - Cover, section and agenda slides never hold `alts`.
- **Selected-only readers:** `deckOf`, `publicDeck`, `PrintDeck`, present and presenter read `item.slide` only.

## Doc block alternatives (in the doc's text)

```ts
type Block = … | { type: 'alternatives'; id: string; shown: Meta; blocks: Block[] /* ordinary, editable */;
                   others: { meta: Meta; markdown: string }[] }
```

- **Serialized** as an `occam:alternatives {#id}` opener (JSON: shown meta, others), then the shown blocks as ordinary
  Markdown, then `occam:end {#id}`. See [contracts/doc-format.md](./contracts/doc-format.md).
- **In the editor:** a container node whose content is `block+` and whose attributes are `shown` and `others`. Typing
  inside changes only the shown alternative.
- **Invariants:**
  - `blocks` is not empty, and groups do not nest.
  - There are 1 to 3 `others`.
  - A form alternative keeps every word or lists what it drops. A spare one keeps every figure, name and date
    (FR-014).
- **`selectShown`** drops the markers. Share links, the Markdown export and viewers use it.

## Operations (pure, the same for slides and blocks)

| Op | Effect | Records history |
|---|---|---|
| `add(target, candidates)` | Appends candidates. Refused past 4 in all, or when a candidate matches an existing hash. Creates `alts` and the original's meta on first use. | Yes (a normal save) |
| `show(target, altId)` | Swaps the shown content and meta with that alternative. | Folded into the next autosave, like a hand edit |
| `keep(target)` | Removes `alts`; the shown content stays. | Yes. Label "Kept: <label>" |
| `dismiss(target, altId)` | Removes that alternative. If it was shown, the next one is shown. With one left, `alts` is removed. | Yes |

## State transitions

```
none ──Alternatives / close call / add_alternatives──▶ open (2–4)
open ──show──▶ open (another shown)
open ──dismiss──▶ open (N−1) ──…──▶ none (one left)
open ──keep──▶ none
open ──hand or agent edit──▶ open (the edit applies to the shown alternative only, slides and docs alike)
open ──every shown block deleted──▶ dismiss (next shown)
```

## Version blobs

- A blob is `slide` when the item has no `alts`, which matches today's hashes.
- Otherwise it is `{ slide, alts }`.
- `slidesOf` and `itemsOf` read both shapes.

## Removed

- `DocProposal`, `ProposalOp`, `MAX_DOC_PROPOSALS` and the `docs.proposals` column.
- Stored proposals are carried over as `alternatives` blocks by the one-off script (R8).
