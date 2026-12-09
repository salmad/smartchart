/* get_guide: the rules an outside agent needs before it writes a slide, from the same sections as the in-app prompt. */
import { HARD_RULES, OFFER_SUGGESTIONS, START_PLAIN, WRITING_JSON } from "../agent/prompt-sections.js";
import { styleBlock } from "../agent/prompts.js";
import { COMMENTS_RULE } from "../comments.js";
import type { Style } from "../types.js";

/** The one formatting line: the doc guide and every tool that takes Markdown end with it. */
export const FORMAT = "Markdown: **bold**, *italic*, [words](https://…); a bare https:// link shows as a pill; ## section, ### subsection, - or 1. lists, > quote, --- divider; a | pipe | table becomes a table figure (change it with update_block). Occam adds [[focus]] for the one phrase to look at.";

const ASK_OUTSIDE = `- Ask your user before writing when you would remove something they did not name (a note, the takeaway, a series, a card, a row, a footnote) or change a slide's template they did not ask to change.
- Ask when you cannot tell what they mean: no figures given for a slide that needs them (ask for them, or whether to use published sources), periods missing between the ones given, figures that do not map onto the slide, a figure that contradicts the slide, or which slide, series or item a change is for.
- Ask with one sentence on what is unclear, then 2–4 numbered options, each a concrete choice the templates can draw. When they answer, do exactly that option.`;

const START_PLAIN_OUTSIDE = `- Reviewing or improving slides: do suggest extras (notes, a takeaway, chart annotations) and why; write them once the user agrees. ${OFFER_SUGGESTIONS}`;

const TOOLS_OUTSIDE = `- New slide: create_slide with the whole slide JSON for its template (get_template gives the card and an example). Existing slide: update_slide with only the paths that change, e.g. { "cards[1].title": "…", "chart.series[0].values[3]": 42 }. null removes an item; the next index appends; reorder by setting the whole list. Indexes start at 0.
- Every write returns issues (fix them with the smallest edit, never by deleting content), warnings (advice), checks (rule checks that failed) and resolved (the "auto" values code picked). A write with wrong shapes is refused with the path and the fix: correct it and write again. next says what to do after the write (fix, judge with check_slide, read the storyline); follow it unless the user wants otherwise.
- Pass request: the user's own words, on every write. Code uses it for "auto" choices.
- Before a meeting, offer to rehearse: read the deck as the room would (a board, investors), ask the hardest question per slide, and with the user's agreement put the answers in each slide's talk field (speaker notes, never drawn; the presenter view shows them). A question the deck cannot answer is a backup slide to suggest, with figures the user gives.
- Sources: name the source in words and link it, \`[FCA report](https://…)\` in \`source\` or \`footnote\`. It shows as the words with a small arrow and opens the page on a click. Never paste a bare address, and link only a page you know exists.
- Pictures (a product screenshot, team photos, logos): add_image with a public link to the picture itself (or its bytes) and the right kind, or for a company's logo its domain ("stripe.com"), then put the { src } it returns where the card says. A logo found from a domain: tell the user where it was found so they can check it. Use pictures the user gave, or asked you to find (a company's logo from its own site or press kit); never a stock photo nobody asked for. If a picture cannot be added, tell the user why and ask for another; do not drop it silently.`;

const SLIDE_STEPS = `- Start: list_decks, or create_deck if the user has none. get_deck gives the style, the links and every slide's slideId; address slides by slideId, never by position.
- get_template once per template before writing or reviewing that kind of slide (its fields, limits, capabilities and an example; cards don't change within a session). A review weighs the capabilities the slide does not use yet (marks, icons, notes…), not only its words.
- Loop: choose a template (list_templates yourself, or suggest_template) → create_slide with the whole slide → fix every issue it returns with the smallest edit → check_slide when the slide is done → check_storyline when the deck is.
- Diagrams (how parts connect): get_template diagram first; its rules say how to draw.
- Write "auto" where the card allows it; code decides. Never set style, layout, colours, page numbers or the footer. Change a slide's template only when the user asked.
- "Another version of slide X": add_alternatives (another template, or fuller or spare), never change_template; the maker picks. Also when suggest_template returns \`close\`: the runner-up. choose_alternative only when asked.
- Only when asked: fix the slide, then resolve_comment; undo with list_versions and restore_version.`;

export function guideText(style: Style): string {
  return [`# Steps\n${SLIDE_STEPS}`, `# Hard rules\n${HARD_RULES}`, `# How to write\n${TOOLS_OUTSIDE}`, `# Start plain\n${START_PLAIN}\n${START_PLAIN_OUTSIDE}`,
    `# When to stop and ask\n${ASK_OUTSIDE}`, `# Comments\n- ${COMMENTS_RULE}`, `# Writing slide JSON\n${WRITING_JSON()}`, `# Style\n${styleBlock(style)}`].join("\n\n");
}

/** get_guide with style "doc": how to write a doc, from the doc format's own words. */
export function docGuideText(): string {
  return [`# What a doc is
A doc is a title, an optional subtitle, and blocks in order: headings (\`##\` sections and \`###\` subsections), paragraphs, lists, quotes, dividers, code, and figures. A figure is one of Occam's components (chart, table, number, cards, steps, summary, pair, image, team, logos, diagram) or a callout, with a caption, notes, a source and a takeaway. Occam draws the page: contents on the side, sections that fold, figures on a canvas. You write content; palette and accent are the user's Look settings, not fields you set on the doc.`,
  `# How to write
- Start: list_docs, then get_doc (or create_doc), and give the user links.edit to watch. Finish with check_doc. get_template with style "doc" gives a figure's card and an example; read it once per kind before writing one.
- Add text with create_block { after, markdown }; add a figure with create_block { after, figure: { kind, body } }. After a block's blockId, "start" or "end". Change a text block with write_doc_text and a figure with update_block at exact paths ({ "chart.series[0].values[3]": 42 }); null removes an item. Move and delete by blockId.
- Every write returns blocks again. A text block's id is made from its words, so it changes when they do: use the ids from the last result, and read the doc again if a call says a block is not there.
- Headings and figures keep their ids (a heading's comes from its first words); link to one with [the plan](#plan).
- ${FORMAT} Indent a list item two spaces to put it under the item above (three levels at most). A line that begins with one of those marks but is plain text starts with a backslash.
- Pages nest: pass \`parent\` to create_doc to start a doc under another page (a doc, a deck or a table), and move_page to move one; keep a deck's supporting docs under the deck.
- Only when asked: fix the block, then resolve_doc_comment (list_doc_comments shows them); undo with list_doc_versions and restore_doc_version.
- Write short, argued paragraphs, one idea per section, opening with its answer; put evidence in figures.
- A doc should read through its exhibits; a wall of text fails check_doc (D7).
- Prefer grouped tables (group rows) when rows fall into categories.
- Other ways to show blocks: add_alternatives { docId, blockIds } (propose_block is gone); the user picks. get_doc marks a group \`<!-- {#id} N ways -->\`.`,
  `# Figures
- Give every figure a caption that says what it shows, and a source in \`source\` (or a \`footnote\`) when it shows figures. Link the source: \`[FCA report](https://…)\`.
- A chart, table or number figure carries the user's figures exactly as given. Never invent a figure or a source; leave \`source\` out and tell the user instead.
- One element stands out per figure (a focus series, card, step, column or row). Bars sorted largest first unless the order means something; time runs oldest to newest. Units in \`format\`; at most two units on one chart.
- Has/lacks and degree judgements (Yes, No, Partly) read faster as marks (✓ ✗ or Harvey balls) than as words.
- A callout is \`{ tone: "note" | "decision" | "risk", text }\`: one or two sentences, for what a reader must not miss.
- Pictures (image, team, logos) need a src from add_image, and docs cannot take uploads yet: leave them out and say so.`,
  `# When to stop and ask
${ASK_OUTSIDE}`,
  `# Checks
- check_doc judges the figures and the structure: a figure with no caption, an empty section, units, sources, one focus, sorted bars, figures a caption claims that the data does not show. It reports; it never changes the doc. Fix what a small edit fixes and tell the user about the rest. ${OFFER_SUGGESTIONS} Chart figures use the same annotation suggestions as slides (by blockId).
- A write that breaks the schema is refused with the path and the fix, and changes nothing: correct it and write again.
- Someone may be editing by hand: a result with a notice says so. Your change is saved; their next Save will be refused until they reload.`].join("\n\n");
}

/** get_guide with style "table": rows, values, fields, and when to ask. */
export function tableGuideText(): string {
  return [`# Tables
A table is a page of rows: a CRM, a tracker, a roadmap. Its columns are the title, the built-ins that are on (status, assignee, start, due, sprint, sub-rows) and its fields. A row's key is the table's prefix plus its number (INV-3). You write rows and fields; you do not set colours, widths or column order.

# Steps
Start: list_tables, or create_table with a preset: blank, roadmap (all built-ins) or investors (Stage, Cheque, Last contact, Owner, Website). Give the user links.edit. get_table gives the columns; list_rows the rows; get_row one row's text, rev, comments and activity. list_changes shows what changed since a date. Nest a page with move_page and kind "table".

# Rows
write_rows takes action and rows. create: { title, values, parent, after, ref }; ref is your name for the row so a later row in the same call can use it as parent. update: { row, title, values }. move: { row, parent (null for the top), before or after }. delete and restore: { row }. Name rows by key. Each row is written on its own: refused rows come back with the reason and the rest are saved.
values: { column: value } by column name. null clears. Choice: the option's name. Person and assignee: a member's name or email. Number: a plain number (1500000, not "£1.5m"); a percent column takes 0.25 for 25%. Date: YYYY-MM-DD. Link: starts https://. Checkbox: true, or false to clear. Status: To do, In progress, Blocked, Done, Backlog or Cancelled. Sprint: any date inside it. A column that is off, or not in the table, is refused.
list_rows filter: { column: value or [values] }, null for empty, or { check: id }.

# Fields
set_table fields replaces the whole list, in order: send every field you keep. Each is { name, type, options, format }: type text, number, choice (options: [{ name }]), date, person, url, email or checkbox. A number's format: { kind: "plain" }, { kind: "currency", symbol: "£" } or { kind: "percent" }. Keep a field's id (from get_table) to rename it; a field left out is deleted with its values. A type change that would lose values is refused with the count.
Add fields the user asked for; do not invent Workstream, Country, Function or Epic. set_table sprints sets the rhythm (first day, 1 to 8 weeks) only when the user asks.
set_table builtins lists those on (status, assignee, start, due, sprint, subrows); off keeps values. The Gantt needs start and due, Sprints sprint, Checks status. set_table layout: { columns (all, by name, in order), title, keys }.

# Pivots
A Pivot is a named summary of a table, saved with it and shown as one of its views. write_pivot create: { name, rows, split, value, filter, exclude, form }. rows and split (optional): a choice, person, checkbox, status or assignee column, or a date as { column, bucket: week, month or quarter }. value: { op: "count" } or { op: sum, avg, min or max, column: a number column }. filter and exclude: like list_rows' filter. form: table, chart, or number (no rows, no split). Every row that passes counts once, sub-rows too. update sends only what changes; get_pivot gives the result, or broken with the reason.

# Linked figures
A chart, table or number slide or doc figure can show a Pivot: recalculate with from { table, pivot, form } and after (new) or figure (same kind). Only recalculate writes from; get_deck, read_slide and get_doc show it. A linked figure changes on demand only.
recalculate figure or all replaces the data, keeping words and marks; a refusal says why. L1 in next: figures changed, so check the title, subtitle or caption; rewording clears it. L3: marks dropped. L2: a hand edit the next recalculate replaces. Unlink (from: null) only when asked.

# Writes
Pass request: the user's own words, on every write. Delete rows or fields only when the user asked. write_row_text replaces a row's text from get_row's rev (no front matter; the row's title is its title); put a doc's link there to tie them together. add_row_comment comments as the user.

# Checks
Rows carry check ids (overdue, blocked…). Checks warn. They never authorise a silent edit.

# Timeline
A timeline slide is a snapshot. Write it with create_slide and chart.kind "timeline". Periods: 3–16, each label at most 8 characters. Rows: at most 12 lines, at most 8 level-0 workstreams. A level-0 row with level-1 rows under it is a group and omits its own start and end. Milestones: at most 6, label at most 16.`].join("\n\n");
}
