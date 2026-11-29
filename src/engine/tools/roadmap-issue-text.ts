/* An issue's words: its description (a doc file without the doc's head) and its comments. Fields and status are
   roadmap writes (roadmap-writes.ts); these two save through their own rows and revisions. */
import { MAX_COMMENT } from '../comments.js'
import { parseBody } from '../docs/parse.js'
import { serializeDoc } from '../docs/serialize.js'
import { NO_EDIT } from '../pages/tree.js'
import { ISSUE_ID, loaded, requireRequest } from './roadmap-input.js'
import { ToolError, WRITE, tool } from './types.js'

const ROADMAP_ID = { type: 'string', description: 'The roadmap id from list_roadmaps or create_roadmap.' } as const
const REQUEST = { type: 'string', description: "The user's own words." } as const

const refusal = (said: string) => {
  if (said === 'foreign') return new ToolError('not_found', 'No such issue.', 'get_roadmap lists the issues.')
  if (said === NO_EDIT) return new ToolError('refused', NO_EDIT, 'Ask an owner of the workspace to make you an editor.')
  return new ToolError('conflict', said, 'Call it again.')
}
const issueOf = (ctx: Parameters<typeof loaded>[0], issueId: string) => {
  const row = loaded(ctx).issues.find((i) => i.id === issueId)
  if (!row) throw new ToolError('not_found', 'No such issue.', 'get_roadmap lists the issues.')
  return row
}

/** A stored description as an agent reads and writes it: the blocks, without the front matter the store keeps. */
export const bodyText = (stored: string): string => stored.replace(/^---\n[\s\S]*?\n---\n\n?/, '')

export const issueTextTools = [
  tool<{ roadmapId: string; issueId: string; markdown: string; baseRev: number; request: string }>({
    name: 'write_issue_body',
    title: "Write an issue's description",
    group: 'roadmaps',
    scope: 'roadmap',
    annotations: WRITE,
    description: "Replace an issue's description with Markdown: ## sections, paragraphs, lists, quotes, code and | pipe | tables (a table becomes a table figure). No front matter; the issue's title is its title. Pass baseRev from get_issue's bodyRev; if someone changed it since, the write is refused and you read it again. Put a doc's link here to tie the doc to the issue.",
    input: { type: 'object', additionalProperties: false, required: ['roadmapId', 'issueId', 'markdown', 'baseRev', 'request'], properties: { roadmapId: ROADMAP_ID, issueId: ISSUE_ID, markdown: { type: 'string' }, baseRev: { type: 'integer', minimum: 0, description: "get_issue's bodyRev." }, request: REQUEST } },
    run: async (ctx, { roadmapId, issueId, markdown, baseRev, request }) => {
      requireRequest(request)
      const row = issueOf(ctx, issueId)
      // The store keeps a doc file, headed by the issue's title.
      const { doc, errors } = parseBody(markdown, row.title)
      if (errors.length) throw new ToolError('bad_input', `markdown: ${errors[0]}`, 'Fix it and call again; nothing was changed.')
      const { theme: _t, accent: _a, ...body } = doc
      const put = await ctx.port.putIssueBody(roadmapId, issueId, serializeDoc(body), baseRev)
      if (put === 'conflict') throw new ToolError('conflict', 'The description changed since you read it.', 'Read it again with get_issue and write from that.')
      if (typeof put === 'string') throw refusal(put)
      return { result: { bodyRev: put.bodyRev } }
    },
  }),

  tool<{ roadmapId: string; issueId: string; text: string; replyTo?: string; request: string }>({
    name: 'add_issue_comment',
    title: 'Comment on an issue',
    group: 'roadmaps',
    scope: 'roadmap',
    annotations: WRITE,
    description: `Add a comment to an issue, as the user, or a reply with replyTo (a comment id from get_issue). Plain text, at most ${MAX_COMMENT} characters. Returns the new comment.`,
    input: { type: 'object', additionalProperties: false, required: ['roadmapId', 'issueId', 'text', 'request'], properties: { roadmapId: ROADMAP_ID, issueId: ISSUE_ID, text: { type: 'string' }, replyTo: { type: 'string', description: 'A comment id from get_issue.' }, request: REQUEST } },
    run: async (ctx, { roadmapId, issueId, text, replyTo, request }) => {
      requireRequest(request)
      issueOf(ctx, issueId)
      const said = text.trim()
      if (!said) throw new ToolError('bad_input', 'text: write the comment.')
      if (said.length > MAX_COMMENT) throw new ToolError('bad_input', `text: ${said.length} characters; at most ${MAX_COMMENT}.`, 'Shorten it, or put the detail in the description.')
      const comments = await ctx.port.addIssueComment(roadmapId, issueId, said, replyTo)
      if (typeof comments === 'string') throw refusal(comments)
      return { result: { comment: comments[comments.length - 1] } }
    },
  }),
]
