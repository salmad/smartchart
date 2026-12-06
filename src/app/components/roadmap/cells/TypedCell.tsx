import { useState } from 'react'
import { ExternalLink, Mail } from 'lucide-react'
import type { FieldDef, FieldValue } from '@/engine/roadmaps/types'
import { numberText } from '@/engine/roadmaps/format'
import { cn } from '@/app/lib/utils'
import { Input } from '../../ui/input'

interface Props {
  field: FieldDef
  value: FieldValue | undefined
  disabled?: boolean
  placeholder?: string
  onPick: (v: FieldValue | null) => void
}

/** "northwind.vc" for https://www.northwind.vc/team. */
const domainOf = (v: string) => {
  try {
    return new URL(v).hostname.replace(/^www\./, '')
  } catch {
    return v
  }
}

/** What the cell reads when it is not being edited: a formatted number, a link's domain, an address. */
function shown(field: FieldDef, value: FieldValue | undefined): string {
  if (value === undefined) return ''
  if (field.type === 'number' && typeof value === 'number') return numberText(field.format, value)
  if (field.type === 'url') return domainOf(String(value))
  return String(value)
}

/** What a typed draft stores: a number (a percent is typed as shown, 25 for 25%), a link (a bare domain gains
    https://), or text; empty clears. What does not parse is sent as typed, and the write says why it is refused. */
function parsed(field: FieldDef, draft: string): FieldValue | null {
  const t = draft.trim()
  if (!t) return null
  if (field.type === 'number') {
    // "£1.5m", "500k", "25%" and "1,200" all read: the symbol and commas drop, a k/m/bn suffix multiplies.
    const m = t.replace(/[,\s]/g, '').replace(field.format?.symbol ?? '', '').replace(/%$/, '').match(/^(-?\d*\.?\d+)(k|m|bn)?$/i)
    if (!m) return t
    const n = Number(m[1]) * ({ k: 1e3, m: 1e6, bn: 1e9 }[(m[2] ?? '').toLowerCase()] ?? 1)
    return field.format?.kind === 'percent' ? n / 100 : n
  }
  if (field.type === 'url' && !/^[a-z]+:\/\//i.test(t) && /^[^\s/]+\.[^\s]+$/.test(t)) return `https://${t}`
  return t
}

/** The raw value to edit: a percent is typed as the number shown ("25" for 0.25). */
function raw(field: FieldDef, value: FieldValue | undefined): string {
  if (value === undefined) return ''
  if (field.type === 'number' && field.format?.kind === 'percent' && typeof value === 'number') return String(Math.round(value * 1e6) / 1e4)
  return String(value)
}

/** A number, link or email cell: reads formatted, edits raw, and writes once on Enter or leaving the cell (a link
    half-typed is never sent). Escape puts the value back. A link or address has a small button to open it. */
export function TypedCell({ field, value, disabled, placeholder, onPick }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const editing = draft !== null
  const commit = () => {
    if (draft === null) return
    const next = parsed(field, draft)
    setDraft(null)
    if (next !== (value ?? null)) onPick(next)
  }
  const number = field.type === 'number'
  const href = value === undefined ? null : field.type === 'url' ? String(value) : field.type === 'email' ? `mailto:${String(value)}` : null
  const OpenIcon = field.type === 'email' ? Mail : ExternalLink
  return (
    <div className="group/typed relative flex items-center">
      <Input
        type="text"
        inputMode={number ? 'decimal' : field.type === 'email' ? 'email' : field.type === 'url' ? 'url' : undefined}
        disabled={disabled}
        value={editing ? draft : shown(field, value)}
        onFocus={() => setDraft(raw(field, value))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            e.stopPropagation()
            setDraft(null)
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur())
          }
        }}
        placeholder={placeholder ?? (disabled ? undefined : '+')}
        aria-label={field.name}
        title={!editing && value !== undefined ? String(value) : undefined}
        className={cn(
          'h-7 rounded-md border-0 px-1.5 text-[13px] text-ink-2 shadow-none transition-colors duration-120 hover:bg-raise focus-visible:bg-raise disabled:cursor-default disabled:opacity-100 disabled:hover:bg-transparent md:text-[13px]',
          number && 'text-right tabular-nums',
          href && !editing && 'pr-7',
          placeholder ? 'placeholder:text-ink-3' : 'placeholder:text-transparent focus-visible:placeholder:text-ink-3 group-hover:placeholder:text-ink-3',
        )}
      />
      {href && !editing && (
        <a
          href={href}
          target={field.type === 'url' ? '_blank' : undefined}
          rel="noopener noreferrer"
          aria-label={field.type === 'url' ? `Open ${shown(field, value)}` : `Email ${String(value)}`}
          className="absolute right-1 grid size-5 place-items-center rounded text-ink-3 opacity-0 outline-none transition-opacity duration-120 hover:bg-raise hover:text-ink focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-ring group-hover/typed:opacity-100"
        >
          <OpenIcon className="size-3.5" strokeWidth={1.75} aria-hidden />
        </a>
      )}
    </div>
  )
}
