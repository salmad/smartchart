# Feature Specification: Plain words in the chat

**Feature Branch**: `005-chat-markup`

**Created**: 2026-12-11

**Status**: Draft

**Input**: Recommendation 1 of the 2026-12-10 design audit, its first item: the chat shows the agent's markup to the maker ("…not highlighted in the title with [[...]]").

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The chat never shows slide markup (Priority: P1)

A founder makes a slide. The reply ends with what is worth a look ("the point isn't highlighted in the title"), in words, with no brackets or notes meant for the agent.

**Why this priority**: Raw markup in the main feature reads as broken and undercuts "checked like a partner".

**Independent Test**: Make a slide whose title has no highlight and no source; read the reply and the checks list.

**Acceptance Scenarios**:

1. **Given** a slide whose point is not highlighted in the title, **When** the reply and the checks list say so, **Then** they say it in words, with no `[[…]]`.
2. **Given** a slide with figures and no source, **When** the reply says so, **Then** it speaks to the maker (add where the figures come from), not to the agent ("ask them", "never invent one").
3. **Given** a reply that quotes slide text with highlight, colour or bold markup, **When** the chat shows it, **Then** the markup is gone and the words stay.

### Edge Cases

- The maker's own messages are shown exactly as typed.
- A reply with no markup is unchanged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Check messages the maker can see MUST be in plain words, with no slide markup and no instructions to the agent.
- **FR-002**: The chat MUST show Occam's replies with slide markup removed, keeping the words.
- **FR-003**: The agent MUST still learn how to fix each check (its prompt already teaches the markup).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: No check message contains `[[`, `[-`, `[+`, "the user" or "never invent".
- **SC-002**: A reply containing markup shows none in the chat.

## Assumptions

- The MCP tip in the chat stays: it is a product decision for the owner (audit recommendation 1, second item).
- The chat panel already opens by default for a new browser; the audit saw it closed because it had been closed before.
