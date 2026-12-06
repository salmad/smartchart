import { useCallback, useRef } from 'react'
import type { Chip } from '@/engine/roadmaps/view'

/** Changes a list of filter chips: a person's view's, or a pivot's. */
export type ChipsChange = (next: (chips: Chip[]) => Chip[]) => void

/** A filter picked tick by tick: its first tick adds a chip, later ticks change that chip, unticking all removes it.
    Shared by the toolbar's Filter, a column header's Filter and a pivot's Filter. Call `reset` each time the menu opens. */
export function useFilterPut(chips: readonly Chip[], onChips: ChipsChange) {
  const slot = useRef<number | null>(null)
  const putAt = useCallback(
    (i: number, chip: Chip | null) => onChips((cs) => (chip ? cs.map((c, j) => (j === i ? chip : c)) : cs.filter((_, j) => j !== i))),
    [onChips],
  )
  const onPut = (chip: Chip | null) => {
    if (slot.current !== null) {
      putAt(slot.current, chip)
      if (!chip) slot.current = null
    } else if (chip) {
      slot.current = chips.length
      onChips((cs) => [...cs, chip])
    }
  }
  const onAdd = (chip: Chip) => onChips((cs) => [...cs, chip])
  const reset = () => { slot.current = null }
  return { putAt, onPut, onAdd, reset }
}
