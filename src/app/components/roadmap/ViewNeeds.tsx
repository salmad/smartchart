import type { ReactNode } from 'react'
import { BUILTINS, type viewNeeds } from '@/engine/roadmaps/builtins'
import type { ViewSettings } from '@/engine/roadmaps/view'
import { Button } from '../ui/button'

type Layout = ViewSettings['layout']
type Needs = NonNullable<ReturnType<typeof viewNeeds>>

const VIEW_NAME: Record<Layout, string> = { table: 'The table', gantt: 'The Gantt', matrix: 'The matrix', sprint: 'Sprints', checks: 'Checks' }
const WHY: Partial<Record<Layout, string>> = {
  gantt: 'It draws each row as a bar from its Start to its Due date.',
  sprint: 'It plans work in sprints, from each row’s Sprint.',
  checks: 'They look for blocked, overdue and unowned work by its status.',
}

const and = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '')

/** A view's place when it can't draw: what it needs, said once, and one way to get it. The matrix's other empty states
    use it too, so every view asks the same way. */
export function NeedsPanel({ label, title, text, action }: { label: string; title: string; text: string; action?: ReactNode }) {
  return (
    <section role="region" aria-label={label} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="mx-auto w-full max-w-sm px-6 py-16 text-center">
        <h2 className="text-[15px] font-medium tracking-[-.01em] text-ink">{title}</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{text}</p>
        {action && <div className="mt-5">{action}</div>}
      </div>
    </section>
  )
}

interface Props {
  layout: Layout
  needs: Needs
  /** Absent for a viewer: they see what is missing, not a button. */
  onSwitchOn?: () => void
  onOpenTable?: () => void
}

/** What a view needs that the table lacks (`viewNeeds`): built-ins to switch on, or a choice column to add. Never an
    empty view. */
export function ViewNeeds({ layout, needs, onSwitchOn, onOpenTable }: Props) {
  const view = VIEW_NAME[layout]
  const label = layout === 'gantt' ? 'Gantt' : layout === 'sprint' ? 'Sprint' : layout === 'checks' ? 'Checks' : 'Matrix'
  if (needs.field) {
    return (
      <NeedsPanel
        label={label}
        title={`${view} needs a choice column`}
        text="Add a choice column such as Stage or Workstream with ＋ in the table. Its options become the columns."
        action={onOpenTable && <Button type="button" onClick={onOpenTable}>Go to the table</Button>}
      />
    )
  }
  const names = and(needs.builtins.map((b) => BUILTINS[b].label))
  const verb = layout === 'checks' || layout === 'sprint' ? 'need' : 'needs'
  return (
    <NeedsPanel
      label={label}
      title={`${view} ${verb} ${names}`}
      text={WHY[layout] ?? ''}
      action={onSwitchOn && <Button type="button" onClick={onSwitchOn}>Switch on {names}</Button>}
    />
  )
}
