# Contract: the editor UI

The look is in the mock (https://claude.ai/artifact/GUr9tz5oSF3DgqtcyQmNV8). It is one set of parts for decks and docs.

## AlternativesBar (`src/app/components/AlternativesBar.tsx`)

- **Shape:** a pill in the app's raise colour with the line-2 ring, the same as the strip's Undo toast. It holds, in
  order:
  - the up and down buttons
  - "k of N" in mono
  - a divider
  - the label (ink) and the why line (ink-2)
  - the keys hint "↑↓ versions · ←→ slides" (ink-3)
  - **Dismiss** (ghost) and **Keep** (primary)
- **Placement:** on decks it sits under the stage, in space that is already reserved, so nothing shifts. On docs it
  floats at the bottom centre of the viewport.
- **Visibility:** editors only, and only while the selected slide or focused block has alternatives.
- **States:**
  - buttons follow shadcn hover, pressed, focus-visible and disabled
  - while Other ways is generating, Keep and Dismiss are disabled and the label reads "Finding other ways…"
- **Accessibility:** `role="group"`, aria-label "Versions of slide N", icon buttons labelled.

## The marker

- **Strip tile:** a grey chip "k/N" with the stack icon in the label row. Under the tile, two thin offset edges draw a
  small stack. Clicking the chip steps down. It is grey, not gold (round 3).
- **Stage:** a vertical dot rail on the slide's right edge, with the shown one drawn longer. It is decorative
  (aria-hidden).
- **Doc block:** a grey chip "k/N" in the left margin and a hairline ring around the block. The rest of the page does
  not move.

## Keys

- ↑ ↓ step through the selected slide's alternatives, or the focused block's. They are inert when there are none.
- ← → stay for slides.
- They are not active while typing in an editable field.

## Other ways (entry points)

- **Slides:** the stage toolbar, beside Edit (E) and Comment (C). It is hidden on cover, section and agenda slides, and
  disabled while a turn runs.
- **Docs:** the block handle menu.
- **Chat:** the intent `other_ways` from the maker's own words. The reply is one sentence.
- **Failure:** if no candidate passes, a toast reads "No other way fits this slide." No marker appears.

## Readers

Present, presenter, PDF, the viewer page and share links show the selected alternative only, with no marker, chip, rail
or bar.
