# Future features

Ideas agreed but not scheduled. Each needs its own brainstorm → spec → plan before building.

## 1. Deck history (git's ideas, not git)
**First slice built (2026-10-04):** Versions panel (preview, restore) and Undo on agent turns. Slides are stored as blobs by hash and each version is a tree, grouped by writer and turn (MCP: one version per request). Spec: `docs/superpowers/specs/2026-10-04-deck-versions-design.md`. MCP agents can `list_versions` and `restore_version` (a restore is a new version). Still open from the list below: per-slide history, named versions, removing blobs no version uses, conflict checks per path.
**Decision (2026-10-02):** keep decks as JSON rows in Postgres. No `.md` storage, no git repo (Slidev's model fits one developer working locally, not a multi-user app on serverless).
Google Docs/Slides (operation log + snapshots), Confluence (a full version per save), Figma, Notion, Linear and Pitch all keep versions in a database or blob storage; none uses git.
- `deck_events` row per write, in the same transaction as the `rev` bump. It records the author kind (human, in-app agent or MCP client), the turn id, the user's request (as the "commit message"), the forward patch and the inverse patch.
- Snapshots every N revisions, at the start of each agent turn, and before a restore. Restore = write the old state as a new revision.
- "Undo this agent turn" in the chat (like Cursor's checkpoints). Warn rather than merge if a human has edited the same paths since.
- History per slide (Pitch-style timeline).
- Later: conflict checks per path; stable ids for table rows and chart series (LLM patches fail on array indexes); history retention as a pricing tier; agent edits as suggestions or branches (Ink & Switch Patchwork, Tiptap). Avoid: CRDTs and OT until there is live co-editing.

## 2. First-run tour, ending at Connect an agent
**Built (2026-10-04):** our own spotlight component (no driver.js), 7 steps (chat, slide, checks, comments, the grid, share, Connect an agent; each step opens what it describes and rings what it opened), from "Take the tour" in the account menu or a one-time nudge after the first slide is made. Spec: `docs/superpowers/specs/2026-10-04-tour-design.md`.
MCP is currently the most useful feature, and the tour exists to lead people there.
- **For:** everyone, with MCP as the finale. Because of that, it explains in plain words what an agent is.
- **Form:** a classic step-by-step tour (Next / Done).
- **Starts:** only from a "Take the tour" entry (account menu), plus one nudge for new users. Never automatic.
- **Steps:** chat → the slide (E edit, F present) → checks ("checked like a partner") → deck strip and views → Look → Share → **Connect an agent**, with Make a key inline (opens `AgentKey`).
- **Empty deck:** opens a sample deck from `starters.json` so every step has something to point at.
- **Build:** not decided. Own Popover-based component vs driver.js.

## 3. Comments in the deck that agents pick up
**Built (2026-10-04):** comments on slides, a badge on the strip, Resolve and Delete, "Ask SmartChart to address"; the in-app agent and MCP (`get_deck`, `read_slide`, `resolve_comment`) address them when asked and resolve with a reply. Spec: `docs/superpowers/specs/2026-10-04-deck-comments-design.md`. **Part-level comments built (2026-10-05):** a Comment button beside Edit (C), one panel for whole-slide and part notes, click a part of the slide to pick it (path and quote saved; a gone part degrades to the whole slide). Still open: comments from share links, @mentions, a deck-wide list, and a resolved comment linking to its version (#1).
The maker leaves notes on a slide, or on a part of it ("this number is from Q2, update it", "too wordy"). An agent (in-app or MCP) reads the open comments and acts on them, then replies and resolves.
Open questions for the brainstorm:
- What a comment anchors to: a slide, or a path inside it.
- Whether agents act on comments automatically, or only when asked ("address the comments").
- How MCP exposes them: e.g. open comments in `get_deck` / `read_slide`, plus `reply_comment` and `resolve_comment`.
- Whether other people can comment through share links.

Pairs well with #1: a resolved comment can link to the revision that fixed it.

Comments are input written by people, so agents treat them as requests to weigh, not commands. A shared viewer's comment never acts with the owner's authority.

## 4. Slide gaps found while designing richer tables (2026-10-03)
**Built (2026-10-04, spec `docs/superpowers/specs/2026-10-04-slide-gaps-design.md`):** the agenda (listed by code from the
chapter dividers, the next chapter highlighted), the text slide (2–3 headlined paragraphs) and bars in table cells
(`bars: true` on a column of figures). Images: see #6. Still open: a capability entry for bars (the table card is at its
seven), and whether the in-app agent should offer to add an agenda when a deck gains its third chapter.

## 5. Mixed halves in the pair (switched on 2026-10-04)
A pair half can be a chart, a table, a number or points. Unlike halves share one floor: the chart's baseline when a half is
a chart, else the taller half's bottom grown by up to half (L5). A table's rows grow to it, points become equal bands with
hairlines, a number sits on it, and a half without a caption keeps the caption's line. A half's overflow is now a fit issue
(the pair stretches, so it was invisible before). Pitch limits are tighter beside a takeaway. The gallery shows one: Number and trend.

## 6. Images and screenshots in slides: the next steps
**Built (2026-10-04, spec `docs/superpowers/specs/2026-10-04-images-design.md`):** the image, team and logos slides, logos in
tables and cards, one-colour logos, `add_image` for MCP and REST, and pictures in the app: drop or paste one into the chat
(the agent gets a src for each use it can have), replace one in edit mode, and add a logo or a person by picking the picture
first. Still to do:
- **Logos from a company domain: built** (`add_image { domain, kind: "logo" }`), from the company's own home page, no logo
  service. Measured on 12 well-known sites: 8 right, 4 refused (blocked pages, logos drawn by script), none wrong. A logo
  service (logo.dev, Brandfetch) would raise the hit rate if refusals become a problem.
- **The user's own crop** of a photo (a focal point), and **images in pair halves**.
- **Original colours** for a logo, as an option beside one colour (one colour stays the default).
- A new row by hand in a table with row logos (it needs a logo too), and pictures for a signed-out maker (local decks).

## 7. Bug hunt: how MCP works in practice (2026-10-04)
Recent MCP testing turned up rough edges. Go through it on purpose: replay real sessions (Claude, Cursor, other clients) against the MCP tools, and list every wrong error, confusing result, wasted call and missing guidance. Fix at the tool or instruction level, then add each case to `tests/agent-harness` so it stays fixed.

## 8. Checks that reach the MCP agent unasked
**Built (2026-10-04):** every write returns `next`: what to fix, when to call check_slide, `check_storyline` once the deck has 2+ content slides (on new slides), and open comments. Rule checks run on every write; model checks stay on request. A chart choice code sets back to "auto" is now a warning, not silent.
Today `check_slide` and `check_storyline` run only when the agent calls them, so many agents never do. Instead, the write tools return the relevant warnings and a suggested next step: after a slide is written, its rule checks; once the deck has 2+ content slides, a hint that the storyline is worth checking, or its open warnings.
- Warnings stay advice (thin harness): the agent weighs them, nothing is rewritten.
- Open question: what runs on every write (cheap rule checks) vs what costs a model call and stays on request.

## 9. Softer checks that make a slide great, not just valid
**First slice built (2026-10-04):** S2 (a claimed change with no annotation) and S3 (judgements in words instead of marks), code-only, at most 2, in the checks popover and as MCP `suggestions`. Spec: `docs/superpowers/specs/2026-10-04-softer-checks-design.md`.
Non-blocking suggestions on top of today's checks: things a partner would say in review. For example: a capability the slide doesn't use yet (marks, icons, a highlight, notes), a title that states a topic instead of a finding, a number with no comparison, a missing source on a figure.
- Shown as suggestions, ranked below real problems, in the app and over MCP (#8).
- Open question: how many to show at once so they help rather than nag.

## 10. Linked sources, so a slide can be verified
**First slice built (2026-10-04):** `[label](https://…)` in source and footnote, clickable in the editor, present and share links, label-only in print. Spec: `docs/superpowers/specs/2026-10-04-linked-sources-design.md`. Still open: per-figure markers, the soft check, a link button in hand editing.
`source` is plain text today. Let it carry links: the source line and footnote markers point to the page, report or dataset behind a number. Optional but recommended: a soft check (#9) suggests a link when a slide shows figures without one.
- Clickable in the app, in present mode and in shared links; shown as plain text in PDF/print, or as a short URL.
- Open question: one source per slide, or one per figure (footnote markers ¹ ² tied to specific numbers).

## 11. Fix what the MCP eval found (2026-10-04)
A first pass of the MCP bug hunt (#7). The MCP eval (`tests/mcp-eval/`: Claude Code with Sonnet 5 making slides through `/mcp/v1`, judged by Opus) traces each miss to the SmartChart text or code that caused it. **Current baseline: `tests/mcp-eval/baselines/2026-10-04-v2.md`** (28 cases × 3): magic 35%, fatal 10%. Its "What confused the agent" section is the fix list, with a quote and a proposed fix for each. Most often blamed:
- **Check messages (tool results), 94 times.** R8 "say where they come from" (34: invites invented sources; the guide forbids them), R12 (17), R11 (12: misses a figure written with its unit, "18 months"), J2 (11: approves causal or "most efficient" titles the data doesn't carry), R13 (comparison tables with a different unit per row), R4 (forces the highlight into a pitch topic title), J5 (a true takeaway swapped for a false one).
- **Template cards (22).** For example, the line chart's "values are written on the data" (only the last point is labelled).
- **Empty account:** the agent asks "create a deck? which style?" instead of creating one (n02 and p02, 6 of 6 runs). The instructions should say to pick the style from the request.
- **Code overriding the agent silently:** an explicit `stacking: "stacked"` came back side by side with no warning; `auto` focus picks a row when the title highlights a column.
- **Wiring:** `check_slide` skipped after the last write (P3 80%); replies without the editor link (P6 62%).
- **Routing:** with no "slide" or "deck" in the request, Claude made a slide in 1 of 9 runs (r01–r03). Whether that is wrong is a product question.

**Done (2026-10-04):** R8's wording no longer invites invented sources; R11 ignores spans of time ("18 months") and says how to fix; the chart card says a line labels only its last point; overridden stacking and marks warn. Also done: `auto` focus picks the item whose exact name the title highlights (FY25, a column) without asking Jev; R4's message names the subtitle for pitch; R13 reads a table the way it is most consistent, so criteria tables pass. **Still open:** R4/J4 when the highlight and the focused item disagree, J2 causal and focus-row checks, J5's message, and the wiring (agents skip get_guide, edit after check_slide).

Measure each batch of fixes against the baseline, as the eval README's "Before and after" says: `npm run eval:mcp -- --n=3 --against=2026-10-04-v2`. t02 changed after the baseline (its prompt lacked the "fit" ratings, so the agent rightly asked), so it reads as a changed case.

## 12. A red-pen review of any deck, in 20 seconds, no signup
Drop in a PPTX, PDF or Google Slides link, even one not made in Occam, and get the partner review: titles that don't make a point, charts that don't prove the claim, slides that repeat each other. Then one button: **Rebuild in Occam**, the same story with every flaw fixed.
- Why: it meets makers where their decks already are, and the before/after is the demo. A shareable review gives people a reason to pass it on. The checks already exist; this puts them in front of people before signup.
- Open questions: reading other formats (text, charts and order from PPTX/PDF), what a guest gets before an account (the review free, the rebuild after signup?), what is shareable without exposing the deck itself, and abuse limits on a public model-backed endpoint.
- Builds on #8 and #9 (checks and softer checks).

## 13. The slide engine behind every agent
When someone asks Claude, ChatGPT or Cursor to "turn this research into slides", the answer should be an Occam deck.
- **Built (2026-10-04):** one step per client in Connect an agent (a command for Claude Code, install links for Cursor and VS Code, config for Claude Desktop via mcp-remote, the raw endpoint for the rest) and the Occam skill for Claude Code (`/agents/occam/SKILL.md`).
- Still to do: listings in MCP directories (outward-facing, the owner's call), OAuth sign-in from inside an agent (ChatGPT needs it), pricing for agent-driven use.

## 14. Speaker notes and the presenter view (built 2026-10-04)
Every template takes `talk`: what to say over the slide, never drawn on it, written by the agent when the maker asks for
speaker notes. P while presenting opens the presenter view: the slide, the next one, the talk and a timer, driving the
presentation from its own keys. Next: edit the talk by hand in edit mode; the PowerPoint export (#12's branch) can carry it
as the slide's notes; a rehearsal timer per slide.

## 15. Rehearse: the room's questions (built 2026-10-04)
Under the storyline, one model call reads the deck as the room (a board, or investors) and asks the hardest question per
slide, with the answer to give from what the deck holds. An answer goes into the slide's speaker notes in one click; a
question the deck cannot answer becomes a request for a backup slide. MCP agents are told to offer the same before a
meeting. Next: show the rehearsed answers in the presenter view beside the talk; a timed run-through.

## 16. Links in the chat are read (built 2026-10-04)
A link pasted on its own becomes an attachment: the server fetches it (public https only, the same address guard as
pictures, /api/read) and the browser reads it with the file readers (PDF, Word, Excel, CSV, text) or keeps a web page's
article text without menus, footers, references or cookie banners. The operator's report, a public Google Doc exported
as PDF, an article: the deck starts from the link. Next: links behind a sign-in (Confluence, Notion) need connectors;
several links in one message.

## 17. Colours from your website (built 2026-10-04)
In the Look panel, a website in, its brand colours out (/api/brand): the colour it declares (theme-color), its logo's
main colour, and the ones its pages use most, each labelled with where it came from. The maker picks; a colour the slide
rules would refuse (too grey, too close to the loss red or the gain green) says so and cannot be picked. Measured on 9
well-known sites: the true brand colour was among the candidates for 6 (Monzo, Xero, Shopify, HubSpot, Figma, Slack),
not for Stripe and Wise (their colours live in stylesheets), and black-and-white brands correctly offer none.
Next: read the site's stylesheets too; offer the brand's own typeface as a note (fonts stay ours).

## 18. To-dos that activate a user (2026-10-05)
A short checklist for a new user (in the app, quiet and dismissable) that walks them to the things that make Occam worth keeping. Each item ticks itself when done:
- Take the tour.
- Connect an agent (make a key).
- Ask your agent to create a deck (it ticks when a deck is written over MCP; offer a sentence to paste, e.g. "Make me a 6-slide deck on …").
- Share a deck (a link made).
- Leave a comment and ask the agent to address it.
Open questions: where it lives (empty-state of the decks list, or the account menu with a progress ring); whether it shows once or until done; what counts as done (server-side events, not clicks, so an agent's actions count); no nagging in the app. Emails are a separate series, see #31.

### 18a. First slice: a dismissable "Connect an agent" prompt (2026-10-07)
Before the full checklist, one item on its own: a small card in the app (decks list or editor corner) saying "Connect an agent: let Claude or Cursor build and edit your decks here", with a primary button that opens `AgentKey` (Make a key) and a close (×) that hides it.
- **Ticks itself, server-side:** it disappears for good once the account has an active key or an MCP write has happened; no manual "done".
- **Dismiss:** × hides it, remembered per account (not only in localStorage); it can be found again in the account menu (Connect an agent) and in the tour. Never comes back unprompted.
- **Shown:** after the first slide, not on a blank first run; at most one such prompt on screen (not alongside the tour nudge).
- **Later:** it becomes the first item of the #18 checklist.

## 19. Re-orient the product to MCP: the agent is how most people will use it (2026-10-05)
Today the app is a chat editor with MCP as an extra. If most work will come through a connected agent (Claude, Cursor, ChatGPT), the app's job changes. Starting thoughts, to brainstorm before building:
- **The app becomes the viewer, the reviewer and the hand-finisher**, not the main author: live view of what the agent is changing (already: presence, events), versions and Undo for what it did, comments as the way a human steers it, hand-edit for the last 5%, present and share.
- **Onboarding starts at Connect an agent**, not the chat: first screen is "connect your agent" with the paste-in config for each client, then a prompt to try ("make a deck on …"). The in-app chat stays for people with no agent, and for quick edits.
- **Design the MCP surface as the product's main UI**: tool descriptions, guides, `next` hints and error messages are the interface copy. Every write returns what to fix next (#8) and suggestions (#9); a deck link is returned with every write so the user can watch.
- **Trust and control for work done by someone else**: Undo per agent turn (built), an "agent activity" feed per deck (who changed what, from which request), and optional "suggest, don't write" mode where an agent's edits wait for approval (#1, agent edits as suggestions).
- **Hand-offs both ways**: the user's comments and hand-edits are visible to the agent (built); add "ask my agent" from the app (a comment addressed to the connected agent rather than the in-app one).
- **Measure it**: first deck made over MCP, share of decks started by an agent, time from connect to first slide.
- Open: whether the in-app chat is kept long term; a hosted remote MCP with OAuth (no keys to paste) instead of keys; which clients to support first and test against (#7, #11).

## 20. Sell Occam through its own gallery slides
**Idea (2026-10-05):** the starters are what visitors and new users see first (the landing's "Every slide you need", Add slide, the tour's sample deck). Make them quietly sell the service: each slide shows the template at work and says something true about Occam, never an advert.
Done: the cover, the problem, the difference (blank canvas against rules and checks), next steps (four steps to a first deck), Three pillars, and the footer ("Occam").
Still the Acme lending story, to rewrite around Occam or a neutral product company (structure unchanged, numbers consistent across slides):
- Executive summary, Number and trend, Mix over time, Market race, Scenarios, Growth to a target, Bridge and Bridge with reasons, Scorecard, 2×2 matrix, Ranking, Key figures, One number, Quote, Product, Partners, Team, Agenda, and the Acme content on the picture and logo starters.
- The terms to hunt for: loan book, lender, warehouse, interchange, borrowers, underwriting, APR, SME card spend.
Rules: claims stay checkable and about the product (what it does, how it checks), no invented statistics or named competitors; comparisons use categories (blank canvas, generic AI slide makers). Do it one slide at a time and review each at full size in both styles; relock `tests/fixtures/example-lines.json` for what rewraps.
Open: whether Acme stays as the sample company for the data slides (it shows a real deck) while the framing slides are Occam, or the whole gallery tells one Occam story.

## 21. Docs: in-app chat agent (2026-10-19)
Occam Docs v1 is MCP plus hand editing (spec: `docs/superpowers/specs/2026-10-19-occam-docs-design.md`). Next: a chat panel in the doc editor, like decks, running GLM on the doc's Markdown through the same doc tools (`create_block`, `update_block`, `write_doc_text`, `check_doc`).

## 22. Docs and decks: live multiplayer (2026-10-19)
v1 keeps one writer at a time (presence, a revision on every save, a stale save refused). Live co-editing, with two people typing at once and seeing each other's cursors, needs a real-time sync layer (a CRDT such as Yjs). Brainstorm it once teams use workspaces daily.

## 23. Move a deck or doc to another workspace (2026-10-19)
M3 puts every deck and doc in exactly one workspace, and a save never moves it: a deck made in your personal workspace stays there. Next: "Move to…" in a deck's or doc's sidebar menu, listing the workspaces where you are an editor or owner. Moving needs edit rights in both places. Its versions, events and share link go with it. Members of the old workspace lose access, so the dialog says who will stop seeing it.

## 24. Workspace invites by email (2026-10-19)
M3 invites by link: the owner creates it in Members, copies it and sends it however they like. It works only for the invited email once signed in, for 7 days. Next: Occam sends the email itself (a transactional email service, a sender domain, and a plain message naming the workspace and who invited you), plus "Copy link" again on an open invite, which today shows only when it is made.

## 25. Docs: pictures, merging, comment polish (2026-10-19)
Left over from the doc editor (M4): image, team and logos figures in docs (they need picture upload for docs, as decks have); a block-level merge of two people's saves, where M4 refuses the second and offers Reload and Copy my text (the editor is now ProseMirror, which makes a rebase of one person's changes onto the other's, and later Yjs, practical); a comment button in the tab order beside each heading and figure (M4 draws it as an overlay on hover); the comments and versions panels as a real bottom Sheet on a phone; and a selection popover that flips below when the selection is on a heading's line.

## 26. Docs over MCP: what M5 left (2026-10-19)
`list_versions`, `restore_version` and comment tools for docs (decks have them); a `deck_events` for docs so the editor can say which block an agent changed; judgment checks (J9, J10) in the page badge, not only in `check_doc`; R13 treating ranges such as "3 to 6 months" as one unit (a slide check, so a change for slides too); a person-voice wording for the badge's messages, which are written for agents today; and the live run against production once M5 is deployed.

## 27. Page tree: what P1 to P4 leave out (2026-10-20)
A Trash with restore for deleted pages (a delete of a branch is permanent today, with a count in the dialog); moving a subtree to another workspace (#23); a push when someone moves the page you have open (the breadcrumb is stale until the next load); a block-level retry when two moves land between the same neighbours (they share a key until the next move; the order stays stable by id); a depth check inside the move's write (the cycle check is there, depth is checked just before).

## 28. Page tree sidebar: what P2 leaves out (2026-10-20)
The sidebar below 900 px (it is hidden there, so Move to…, the keyboard moves and the subpage `+` have no touch home until a slide-over exists); a list window for very large workspaces if a production build janks (1,000 pages expanded a 200-child branch in about 0.8 s in a development build); the header path below 1200 px, where it shares the left third with the view switch, not yet looked at; a viewer's tree not yet looked at by eye.

## 29. Page tree drag and drop: what P3 leaves out (2026-10-21)
Dragging by touch (native HTML5 drag does not start from a finger on most phones, and the sidebar is hidden below 900 px anyway; Move to… and the keys are the way until a slide-over exists); dragging a page into another workspace (#23); a custom drag image (the browser's own is used); multi-select drag. The drag has no keyboard form of its own by design: the keys and Move to… do the same thing, and a drop is announced to screen readers.

## 30. Page tree over MCP: what P4 leaves out (2026-10-21)
A `list_pages` returning the whole tree in one call (agents find a parent through `list_docs` and `list_decks` today); placing a page by position number instead of `before` / `after` a sibling; agents moving a page into another workspace (#23). A live MCP run against a real database was not done.

## 31. Engagement emails that walk a new maker to the wow moment (2026-11-07)
A short series of emails for new makers, sent when something does or doesn't happen in the product rather than on fixed dates. Each email skips the step once it is done. This replaces #18's "no emails" for this series only; #18 stays the in-app half.
- **The wow moment:** the maker's own material (a report, a PRD, a link) turned into a checked, on-brand deck or doc that they share with the room.
- **Themes, in order (owner, 2026-11-07):** (1) connect Occam to your agent over MCP; (2) how to make better slides, each email linking to one of our short videos and the same fix done in Occam (the emails never name Instagram or reels); (3) what Occam can do: the slide templates (from `starters.json`, never another example set); (4) advanced features such as CAGR on charts, notes and marks; (5) making docs, not only decks. Other emails are not mainly prompts to copy.
- **Cadence:** about 5–7 emails in the first 14 days. At most one every two days, never two on one day, one action per email, and nothing after day 30 unless the maker is active (then one product note a month at most). No upgrade pushes in the first two weeks.
- **What it learns from the best:**
  - Gamma (8 emails in 6 days, 3 upgrade pushes, two days with two emails each): copy the one-action welcome and the congratulations after a first edit; avoid the volume and the repeats.
  - Airbnb hosts: each email shows real progress ("done / left") and branches on what the person actually did.
  - PostHog and Heap: send emails on product events, stop once the maker activates, hold back a control group.
  - Gmail: keep spam complaints under 0.3% and offer one-click unsubscribe.
- **Look:** plain and founder-signed, in USERS.md's vocabulary. Show the maker's own slide as a thumbnail where possible (we have the renderer).
- **Thin harness:** the server sends events (signed up, deck or doc made, key made or MCP write, link shared, comment resolved). A sequencing tool (Loops or Customer.io) holds the series, and a sender (Resend) on the occamslides.com domain delivers it. The same sender serves workspace invites (#24).
- **Measure:** the share of new makers who make a deck or doc from their own material and share it within 7 days, against a held-back group that gets no emails.
- **Open:** which tool; consent wording at signup; whether signed-out makers (local decks) are reached at all; which videos map to which feature.

## 32. A dense consulting style, chosen by sight (2026-11-17)
A third deck style for decks read rather than presented: 1:1 meetings, pre-reads, decks that have to stand on their own. Density runs one way: pitch (least dense), consulting, then dense consulting. Agreed with the owner while building flows and heat tables (branch `flow-heat-tables`); scheduled after that plan's Tasks 7–8 so its limits are calibrated once.
- **Why:** consulting sets body and table text at 28px (14pt), the top of the usual 12–14pt range. A ⅓ column then holds little: a one-line flow box fits about 36 characters, and the FinBridge slides needed shorter copy at true ⅔·⅓.
- **Built as a third style, not a switch (owner, 2026-11-17):** consulting's head and structure with its own type scale (body and tables about 23px, notes about 21px, flow boxes about 20px) and its own limits (about 25–30% more), so the per-style machinery (fields, budgets, agent guide, starters, line locks, review page) carries it. Limits re-measured with the stress slides, not scaled by hand.
- **Chosen by sight (owner):** the maker picks the deck's style from three sample slides drawn side by side (the same slide in pitch, consulting and dense), not from names. Built from a starter in `starters.json`.
- **Switching style on a deck:** checks warn where content outgrows the new limits (dense to consulting); nothing is rewritten.
- **Open:** the style's name in the app and to the agent; whether pitch, consulting and dense share one gallery or each gets its own; the agent's guide for the dense style.

## 33. Flows and heat tables (closed 2026-12-05)
The flow is gone: agent-drawn diagrams (`specs/001-agent-drawn-diagrams/`) replaced it, beside a table, full width and as a doc figure. Hand editing, nesting and docs are answered or superseded by #34. Still open from here: **a pitch side heading with a takeaway** overflows by 12px beside a full table (now for notes and side diagrams); the fit lint catches it, but validate should refuse it (or the row budget count the heading).

## 34. Agent-drawn diagrams: what the first build leaves out (2026-12-05)
From `specs/001-agent-drawn-diagrams/`. Agreed but not built:
- **Dragging**: moving, resizing or adding a part by hand in the editor. Today a maker fixes a label in place (`diagram.text[i]`) and asks the agent for any layout change.
- **A diagram beside a chart**: the renderer and side frame would carry it; the chart's template card has no room in the agent's token budget yet.
- **Curves**: curved arrows (path commands beyond M, L, H, V, Z). Today an arrow is straight or an elbow the agent routes itself; a crossing is a check warning, never rerouted.
- **The in-app agent drawing a side diagram**: it gets only the slide's own card and no `get_template`, so it sees the side frame but not the drawing rules.

## 35. Status as a Matrix axis (2026-12-06)
From `specs/002-tables-pivots/` (FR-003 says the Matrix uses "any choice columns (or status)"). Today the Matrix spreads only across a table's fields, so a table with Status on and no fields is asked for a choice column (`viewNeeds` in `src/engine/roadmaps/builtins.ts`). To build: Status as a column axis in `liveMatrix` and `matrixGrid` (`src/engine/roadmaps/matrix.ts`), in its fixed order (Backlog → Cancelled), offered in the Matrix display menu only while Status is on; then `viewNeeds` asks for a choice column only when there is no field and Status is off.

## 36. Import a table from Airtable, CSV or Sheets (2026-12-08)
Left out of `specs/002-tables-pivots/` (Assumptions, out of scope); the design called it the natural next step. A maker
whose investor list or tracker already lives elsewhere brings it into a table, rather than typing it again.
- **Start with CSV and Excel files:** the browser already reads them as chat attachments (#16), so a table can come from
  the same readers. Each column becomes a field; its type is inferred from the values (number, date, link, email,
  checkbox, a choice when few values repeat), and the maker confirms it before anything is written.
- **Then Google Sheets and Airtable:** these sit behind a sign-in and need connectors (OAuth), as #16 notes for Notion and
  Confluence.
- **Open:** whether an import maps onto a preset (Investor CRM's Stage and Cheque) or always makes a Blank table; a re-import
  that updates rows by a key column, or a one-off copy only; what the agent's tool looks like (a file id, or rows it has
  already read); currency and percent detection from formatted cells ("£1.5m", "25%").

## 37. Custom status stages (2026-12-08)
Left out of `specs/002-tables-pivots/` (FR-004, Assumptions): Status keeps its fixed list (Backlog, To do, In progress,
Blocked, Done, Cancelled), and a CRM uses its own Stage choice field instead.
- **Why later:** makers may want Status itself to carry their stages (Intro → Committed) and keep what Status gives: the
  progress roll-ups, "hide done", and the checks for overdue and blocked rows.
- **The catch:** those features need to know which stages mean done, cancelled and blocked. Custom stages would each need
  a kind (open, blocked, done, cancelled), as Linear's workflow states have, and every check and roll-up would read the
  kind, not the name.
- **Open:** per table or per workspace; what happens to rows when a stage is removed; whether a choice field can be
  promoted to Status, to bring a CRM's Stage under it.
