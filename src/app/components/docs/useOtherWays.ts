/* Other ways from a doc block's handle (spec 003): Occam makes them (otherDocWays: the router picks forms, the model
   writes each, code checks each and what it keeps of the words), then they go beside the block in the editor, which
   saves them with the draft. The block may change meanwhile: then nothing is added and the writer is told. */
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { otherDocWays } from '@/engine/agent/alternatives'
import { agentStep, jev } from '@/engine/agent/llm'
import { addWaysAt, waysSource } from './editor/alternatives'
import type { DocEdit } from './useDocEdit'

export const NO_OTHER_DOC_WAY = 'No other way fits this block.'

export interface OtherWays {
  /** Occam is making ways now. */
  busy: boolean
  /** Why Other ways cannot run now, as a sentence; null when it can. */
  blocked: string | null
  /** Whether the block at that entry can have other ways (not a heading or a divider). */
  can: (index: number) => boolean
  run: (index: number) => void
}

export function useOtherWays(edit: DocEdit, live: boolean): OtherWays {
  const [busy, setBusy] = useState(false)
  const blocked = !live ? 'Occam’s models are offline right now.' : busy ? 'Occam is finding other ways.' : edit.saving ? 'Saving…' : null
  const can = useCallback((index: number) => !!edit.editor && !!waysSource(edit.editor, index), [edit.editor])
  const run = useCallback((index: number) => {
    const editor = edit.editor, src = editor ? waysSource(editor, index) : null
    if (!editor || !src || blocked) return
    setBusy(true)
    void otherDocWays({ blocks: src.blocks, have: src.have, spare: src.spare, jev, agentStep })
      .then((r) => {
        const out = r.candidates.length ? addWaysAt(editor, src.node, r.candidates) : 'none'
        if (out === 'none') toast(NO_OTHER_DOC_WAY)
        else if (out === 'gone') toast('That block changed while Occam was working. Ask again.')
        else editor.view.focus()
      })
      .catch(() => toast('Occam couldn’t reach the models. Try again.'))
      .finally(() => setBusy(false))
  }, [edit.editor, blocked])
  return { busy, blocked, can, run }
}
