import { Check } from 'lucide-react'
import type { FieldType } from '@/engine/roadmaps/types'
import { DropdownMenuItem } from '../ui/dropdown-menu'
import { MENU_ICON } from '../menu'
import { FIELD_TYPE_ICON } from './FieldIcon'

/** What each type holds, said where a column is made or changed. */
export const FIELD_TYPES: { type: FieldType; label: string; hint: string }[] = [
  { type: 'text', label: 'Text', hint: 'Free text, like a note.' },
  { type: 'number', label: 'Number', hint: 'A figure, like a cheque or a budget.' },
  { type: 'choice', label: 'Choice', hint: 'A fixed list, like Stage. Groups and pivots keep its order.' },
  { type: 'date', label: 'Date', hint: 'A day, like a last contact.' },
  { type: 'person', label: 'Person', hint: 'Someone in the workspace, like an owner.' },
  { type: 'checkbox', label: 'Checkbox', hint: 'Ticked or not, like a warm intro.' },
  { type: 'url', label: 'Link', hint: 'A web address; opens in a new tab.' },
  { type: 'email', label: 'Email', hint: 'An address you can write to.' },
]

export const typeLabel = (t: FieldType) => FIELD_TYPES.find((x) => x.type === t)?.label ?? t

/** The type list, as menu items: shared by ＋ (make a column) and a header's Type (change one). */
export function FieldTypeItems({ current, onPick }: { current?: FieldType; onPick: (type: FieldType) => void }) {
  return (
    <>
      {FIELD_TYPES.map((t) => {
        const Icon = FIELD_TYPE_ICON[t.type]
        return (
          <DropdownMenuItem key={t.type} className="items-start" aria-label={t.label} aria-description={t.hint} onSelect={() => onPick(t.type)}>
            <Icon {...MENU_ICON} className="mt-0.5" aria-hidden />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-ink">{t.label}</span>
              <span className="text-[12px] leading-[1.4] text-ink-3">{t.hint}</span>
            </span>
            {current === t.type && <Check {...MENU_ICON} className="mt-0.5" aria-hidden />}
          </DropdownMenuItem>
        )
      })}
    </>
  )
}
