# Contract: what diagram checks report

Warnings, prefixed `diagram: ` on slides; the content is never changed. Server-side (from coordinates) unless marked
browser. Text-fit messages are estimated on the server and measured in the browser, with the same wording.

| Check | Message |
|---|---|
| Box overlap | `box 'A' overlaps box 'B'` |
| Frame edge | `box 'A' crosses the edge of group 'G'` |
| Link crossing | `link from 'A' crosses box 'B'` / `link from 'A' crosses group 'G'` |
| Label collision | `label 'L' overlaps box 'B'` / `… overlaps label 'M'` / `… overlaps a link` |
| Text fit | `box 'A': text runs Npx past its right edge` |
| Out of frame | `'A' is outside the frame (W×H)` |
| Legend | `N tones and no legend` (not when steps alone join the parts) |
| Step | `link from 'A': a step is one straight line` |
| Density | `N boxes; at most 12. Split the diagram or merge boxes.` / `N links; at most 8. …` |

The part is named by its first text; an unnamed part is named by kind and position (`box at 120,40`).
