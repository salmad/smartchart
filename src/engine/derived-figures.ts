/* Figures a slide alternative may work out from the original's (spec 003 FR-013, owner 2026-12-09): a total, or a part's share
   of that total, within one table or one chart, which code recomputes to the rounding shown. The parts are the original's
   own figures above it in its column, left of it in its row, or in the series before it. Nothing else is worked out: an
   average, a ratio between forms or a count of marks stays a figure the original does not show. */
import { numbersIn } from "./agent/checks.js";
import { plain } from "./slides/schema.js";
import type { Cell, Slide } from "./types.js";

interface Grid { at: (number | null)[][]; path: (r: number, c: number) => string[] }

/** The shown figure, to its own rounding, is the exact one. */
const within = (shown: number, exact: number) => Math.abs(shown - exact) <= 0.5 * 10 ** -((String(shown).split(".")[1] ?? "").length) + 1e-9;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** A cell's one figure, signed ("-£1.4m" is −1.4); null when it shows none or several. */
function figureIn(c: Cell | undefined): number | null {
  const t = typeof c === "string" ? c : c?.value;
  if (typeof t !== "string") return null;
  const words = plain(t), n = numbersIn(words);
  return n.length === 1 ? (/^[^\d]*[-−]/.test(words) ? -n[0] : n[0]) : null;
}

function gridsOf(s: Slide): Grid[] {
  const out: Grid[] = [];
  const rows = s.table?.rows;
  if (rows) out.push({ at: rows.map((r) => r.cells.map(figureIn)), path: (r, c) => [`table.rows[${r}].cells[${c}]`, `table.rows[${r}].cells[${c}].value`] });
  const charts: [string, Slide["chart"]][] = [["chart", s.chart], ...(s.halves ?? []).map((h, i): [string, Slide["chart"]] => [`halves[${i}].chart`, h.chart])];
  for (const [at, chart] of charts) {
    const series = chart?.series;
    if (series?.length) out.push({ at: series.map((x) => (x.values ?? []).map((v) => (typeof v === "number" ? v : null))), path: (r, c) => [`${at}.series[${r}].values[${c}]`] });
  }
  return out;
}

/** Paths of the figures in an alternative that are a total or a share of the original's figures, recomputed. */
export function recomputed(alt: Slide, onOriginal: (n: number) => boolean): Set<string> {
  const ok = new Set<string>();
  for (const { at, path } of gridsOf(alt)) {
    const base = (r: number, c: number) => { const v = at[r]?.[c]; return v !== null && v !== undefined && onOriginal(Math.abs(v)) ? v : null; };
    at.forEach((row, r) => row.forEach((v, c) => {
      if (v === null || base(r, c) !== null) return;
      // The parts: the original's figures above in the column, and left in the row.
      const lines = [at.slice(0, r).map((_, i) => base(i, c)), row.slice(0, c).map((_, j) => base(r, j))].map((l) => l.filter((x): x is number => x !== null));
      const fits = lines.some((parts) => {
        if (parts.length < 2) return false;
        const total = sum(parts);
        return within(v, total) || (total !== 0 && parts.some((p) => within(v, (p / total) * 100)));
      });
      if (fits) path(r, c).forEach((p) => ok.add(p));
    }));
  }
  return ok;
}
