/* The gallery's two slides with a diagram beside a table (starters.json): one on its right, and a heat grid with the
   diagram that produces it on its left. Shared by the unit and browser tests, so they test what the gallery shows. */
import starters from '../../src/engine/starters/starters.json' with { type: 'json' }

type SideSlide = { template: 'table'; diagram: { svg: string }; diagramSide?: 'left' | 'right'; table: { columns: object[]; rows: { cells: unknown[]; style?: string }[] }; [k: string]: unknown }
const pick = (id: string) => {
  const s = starters.slides.find((x) => x.id === id)
  if (!s) throw new Error(`starter ${id} missing`)
  return s.consulting as unknown as SideSlide
}
export const TABLE_DIAGRAM = pick('table-flow')
export const HEAT_GRID = pick('heat-grid')
