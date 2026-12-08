/* What a new table starts as (research R13). `create_table` and the new-page menu read this one list. */
import { BUILTIN_IDS, PREFIX, type BuiltinId, type FieldDef, type TableLayout } from './types.js'
import { defaultLayout } from './builtins.js'

export type PresetId = 'blank' | 'roadmap' | 'investors'

export interface Preset {
  id: PresetId
  label: string
  /** One line for the picker. */
  hint: string
  builtins: BuiltinId[]
  fields: FieldDef[]
  layout: TableLayout
}

const STAGES = ['Intro', 'Pitched', 'DD', 'Term sheet', 'Committed', 'Passed']

const INVESTOR_FIELDS: FieldDef[] = [
  { id: 'fld_stage', name: 'Stage', type: 'choice', options: STAGES.map((name) => ({ id: name.toLowerCase().replace(/ /g, '_'), name })) },
  { id: 'fld_cheque', name: 'Cheque', type: 'number', format: { kind: 'currency', symbol: '£' } },
  { id: 'fld_contact', name: 'Last contact', type: 'date' },
  { id: 'fld_owner', name: 'Owner', type: 'person' },
  { id: 'fld_site', name: 'Website', type: 'url' },
]

const named = (layout: TableLayout, title: string, keys: boolean): TableLayout => ({ ...layout, title, keys })

export const PRESETS: readonly Preset[] = [
  { id: 'blank', label: 'Blank', hint: 'A name column; add the rest', builtins: [], fields: [], layout: named(defaultLayout([], []), 'Name', false) },
  {
    id: 'roadmap',
    label: 'Roadmap',
    hint: 'Status, owners, dates and sprints',
    builtins: [...BUILTIN_IDS],
    fields: [],
    layout: defaultLayout(BUILTIN_IDS, []),
  },
  {
    id: 'investors',
    label: 'Investor CRM',
    hint: 'Stage, cheque, last contact, owner',
    builtins: [],
    fields: INVESTOR_FIELDS,
    layout: named(defaultLayout([], INVESTOR_FIELDS), 'Name', false),
  },
]

export const isPresetId = (id: unknown): id is PresetId => PRESETS.some((p) => p.id === id)

/** A fresh copy of a preset, safe to change. */
export function preset(id: PresetId): Preset {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0]
  return structuredClone(p)
}

/** Row keys' prefix, made from the name and never asked: its initials ("Seed round investors" → "SRI"), or the first
    letters of a one-word name ("Investors" → "INV"); always 2–6 letters or digits starting with a letter. */
export function prefixFor(name: string): string {
  const words = name.trim().split(/\s+/).map((w) => w.replace(/[^a-zA-Z0-9]/g, '')).filter(Boolean)
  const initials = words.map((w) => w[0]).join('').toUpperCase().replace(/^[^A-Z]+/, '')
  const p = initials.length >= 2 ? initials.slice(0, 6) : (words.join('').toUpperCase().replace(/^[^A-Z]+/, '').slice(0, 3))
  return PREFIX.test(p) ? p : 'TBL'
}
