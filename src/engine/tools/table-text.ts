/* A row's words: its text (a doc file without the doc's head) and its comments. Values are write_rows; these two save
   through their own rows and revisions. */
import { MAX_COMMENT } from '../comments.js'
import { parseBody } from '../docs/parse.js'
import { serializeDoc } from '../docs/serialize.js'
import { FORMAT } from './guide-text.js'
import { REQUEST, ROW, TABLE, loaded, refusal, requireRequest, rowOf } from './table-input.js'
import { ToolError, WRITE, tool } from './types.js'

export const tableTextTools = [
  tool<{ table: string; row: string; text: string; rev: number; request: string }>({
    name: 'write_row_text',
    title: "Write a row's text",
    group: 'tables',
    scope: 'roadmap',
    annotations: WRITE,
    description: "Replace a row's text, from get_row's rev. " + FORMAT,
    input: { type: 'object', additionalProperties: false, required: ['table', 'row', 'text', 'rev', 'request'], properties: { table: TABLE, row: ROW, text: { type: 'string' }, rev: { type: 'integer', minimum: 0 }, request: REQUEST } },
    run: async (ctx, { row, text, rev, request }) => {
      requireRequest(request)
      const t = loaded(ctx), r = rowOf(t, row)
      // The store keeps a doc file, headed by the row's title.
      const { doc, errors } = parseBody(text, r.title)
      if (errors.length) throw new ToolError('bad_input', `text: ${errors[0]}`, 'Fix it and call again; nothing was changed.')
      const { theme: _t, accent: _a, ...body } = doc
      const put = await ctx.port.putIssueBody(t.roadmap.id, r.id, serializeDoc(body), rev)
      if (put === 'conflict') throw new ToolError('conflict', 'The text changed since you read it.', 'Read it again with get_row and write from that.')
      if (typeof put === 'string') throw refusal(put)
      return { result: { rev: put.bodyRev } }
    },
  }),

  tool<{ table: string; row: string; text: string; replyTo?: string; request: string }>({
    name: 'add_row_comment',
    title: 'Comment on a row',
    group: 'tables',
    scope: 'roadmap',
    annotations: WRITE,
    description: 'Comment on a row as the user, or reply with replyTo (a comment id from get_row).',
    input: { type: 'object', additionalProperties: false, required: ['table', 'row', 'text', 'request'], properties: { table: TABLE, row: ROW, text: { type: 'string' }, replyTo: { type: 'string' }, request: REQUEST } },
    run: async (ctx, { row, text, replyTo, request }) => {
      requireRequest(request)
      const t = loaded(ctx), r = rowOf(t, row)
      const said = text.trim()
      if (!said) throw new ToolError('bad_input', 'text: write the comment.')
      if (said.length > MAX_COMMENT) throw new ToolError('bad_input', `text: ${said.length} characters; at most ${MAX_COMMENT}.`, "Shorten it, or put the detail in the row's text.")
      const comments = await ctx.port.addIssueComment(t.roadmap.id, r.id, said, replyTo)
      if (typeof comments === 'string') throw refusal(comments)
      return { result: { comment: comments[comments.length - 1] } }
    },
  }),
]
