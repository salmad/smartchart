/* Alternatives from a doc block's handle (spec 003): Occam makes them (makeDocAlternatives: the router picks forms, the model
   writes each, code checks each and what it keeps of the words), then they go beside the block in the editor, which
   saves them with the draft. The block may change meanwhile: then nothing is added and the writer is told. */
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { makeDocAlternatives } from '@/engine/agent/alternatives'
import { agentStep, jev } from '@/engine/agent/llm'
import { addAlternativesAt, alternativesSource } from './editor/alternatives'
import type { DocEdit } from './useDocEdit'

const NO_DOC_ALTERNATIVE = 'No alternative fits this block.'

export interface DocAlternatives {
  /** Occam is making alternatives now. */
  busy: boolean
  /** Why Alternatives cannot run now, as a sentence; null when it can. */
  blocked: string | null
  /** Whether the block at that entry can have alternatives (not a heading or a divider). */
  can: (index: number) => boolean
  run: (index: number) => void
}

export function useDocAlternatives(edit: DocEdit, live: boolean): DocAlternatives {
  const [busy, setBusy] = useState(false)
  const blocked = !live ? 'Occam’s models are offline right now.' : busy ? 'Occam is finding alternatives.' : edit.saving ? 'Saving…' : null
  const can = useCallback((index: number) => !!edit.editor && !!alternativesSource(edit.editor, index), [edit.editor])
  const run = useCallback((index: number) => {
    const editor = edit.editor, src = editor ? alternativesSource(editor, index) : null
    if (!editor || !src || blocked) return
    setBusy(true)
    void makeDocAlternatives({ blocks: src.blocks, have: src.have, spare: src.spare, jev, agentStep })
      .then((r) => {
        const out = r.candidates.length ? addAlternativesAt(editor, src.node, r.candidates) : 'none'
        if (out === 'none') toast(NO_DOC_ALTERNATIVE)
        else if (out === 'gone') toast('That block changed while Occam was working. Ask again.')
        else editor.view.focus()
      })
      .catch(() => toast('Occam couldn’t reach the models. Try again.'))
      .finally(() => setBusy(false))
  }, [edit.editor, blocked])
  return { busy, blocked, can, run }
}
