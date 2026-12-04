# Contract: what an agent may write in `diagram.svg`

Exposed to agents through `get_template` (slide and doc), `get_guide` (the Diagrams section) and the in-app prompt.

## Elements

`g rect line polyline path circle text tspan title desc`. Anything else is refused.

## Attributes

`x y width height rx x1 y1 x2 y2 points d cx cy r dx dy class text-anchor dominant-baseline transform`

- `d`: absolute `M L H V Z` commands only.
- `transform`: `translate(x[,y])` only.
- Refused: `style fill stroke font-* filter href xlink:href on*` and any attribute not listed.

## Classes

| Class | On | Meaning |
|---|---|---|
| `group` | `g` | A titled frame; its `rect` is the frame, its first `text` the title |
| `box` | `g` | A box; its `rect` is the box, its `text`s the title and line |
| `chip` | with `box` | One input among several: quieter, its title at the line size |
| `lane` | `g` | A lane: a hairline row and its name (a `label` text) |
| `tone-focus` `tone-2` `tone-3` `tone-outline` | `group` `box`, legend swatches | Colour role; no tone is neutral; outline is a test or the outcome a stack ends on |
| `title` `line` | `text` | The two text styles in a box or group |
| `label` | `text` | A link label or annotation; also a lane's name |
| `caps` | with `label` | A row's tag in a stack, in mono capitals |
| `op` | `text` | An operator at a branch (− × + ÷) |
| `link` | `line` `polyline` `path` | An arrow |
| `both` `plain` `dashed` `step` | with `link` | Two-way; no head; dashed; a chevron in the gap, no line (one straight hop) |
| `legend` | `g` | The legend; swatches carry the tones they explain |

Unknown classes are refused.

## Frames and text sizes

Given per style and slot by `DIAGRAM_FRAMES` and `DIAGRAM_EM` (printed in the guide from the constants).

## Errors (refusals)

`diagram.svg: <tag> is not allowed (allowed: …)`, `diagram.svg: attribute "x" is not allowed on <tag>`,
`diagram.svg: class "x" is not in the vocabulary`, `diagram.svg: path commands must be M, L, H, V or Z (found C)`,
`diagram.svg: transform must be translate(…)`, `diagram.svg: malformed at character N: …`, `diagram.svg: empty`.
