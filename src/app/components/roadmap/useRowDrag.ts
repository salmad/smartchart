import { useCallback, useState, type DragEvent } from 'react'
import type { Issue } from '@/engine/roadmaps/types'
import type { RoadmapOp } from '@/engine/roadmaps/ops'
import { issueDropRefusal, issueDropTarget } from './issueDrop'

const MIME = 'application/x-occam-issue'

interface Options {
  issues: Issue[]
  /** False with sub-rows off: a drop never puts a row under another. */
  nests: boolean
  canEdit: boolean
  act: (op: RoadmapOp) => 'ok' | string
  onRefused: (msg: string) => void
}

export function useRowDrag({ issues, nests, canEdit, act, onRefused }: Options) {
  const [dragId, setDragId] = useState<string | null>(null)

  const start = useCallback((id: string) => (e: DragEvent<HTMLTableRowElement>) => {
    if (!canEdit) { e.preventDefault(); return }
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData(MIME, id)
    setDragId(id)
  }, [canEdit])

  const end = useCallback(() => setDragId(null), [])

  const over = useCallback((overId: string) => (e: DragEvent<HTMLTableRowElement>) => {
    if (!dragId || dragId === overId) return
    const rect = e.currentTarget.getBoundingClientRect()
    const y = (e.clientY - rect.top) / Math.max(1, rect.height)
    const drop = issueDropTarget(issues, dragId, overId, y, nests)
    if (drop) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      return
    }
    // Allow `drop` to fire so a refused re-parent can show its sentence (invalid zones still need preventDefault).
    if (issueDropRefusal(issues, dragId, overId, y, nests)) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'none'
    }
  }, [dragId, issues, nests])

  const dropOn = useCallback((overId: string) => (e: DragEvent<HTMLTableRowElement>) => {
    if (!dragId) return
    const rect = e.currentTarget.getBoundingClientRect()
    const y = (e.clientY - rect.top) / Math.max(1, rect.height)
    const target = issueDropTarget(issues, dragId, overId, y, nests)
    setDragId(null)
    if (!target) {
      const refusal = issueDropRefusal(issues, dragId, overId, y, nests)
      if (refusal) onRefused(refusal)
      return
    }
    e.preventDefault()
    const out = act({ op: 'move', id: dragId, parentId: target.parentId, before: target.before, after: target.after })
    if (out !== 'ok') onRefused(out)
  }, [act, dragId, issues, nests, onRefused])

  return { dragId, start, end, over, dropOn }
}
