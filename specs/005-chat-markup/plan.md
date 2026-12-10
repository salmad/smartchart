# Implementation Plan: Plain words in the chat

**Spec**: [spec.md](spec.md)

- `src/engine/agent/checks.ts`: R4 failing message "The point isn't highlighted in the title" (pitch: "…in the title or subtitle"); R8 failing message "Figures with no source or footnote: add where they come from".
- `src/app/components/Chat.tsx`: bot and error paragraphs render `plain(text)` (schema's plain: highlight, colour, bold and link markup out, words kept). User messages unchanged.
- Tests: unit test that no rule check message carries markup or agent words; unit test for the chat's reply text; update tests that assert the old strings.
