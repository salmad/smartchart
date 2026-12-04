/* The room a consulting table's text has, worked out from the slide JSON alone: no DOM, so the validator can price a
   table before it is drawn. It mirrors sizeTable (components/fit.ts) and the table CSS (components.css), measured at
   1920×1080 in the dev fixture; tests/browser/table-space.spec.ts holds it to the drawn slide. Widths err wide, so a
   cell that fits here fits when drawn. */
import { columnAlign } from "./align.js";
import { plainOf } from "./markup.js";
import type { Cell, Table } from "../types.js";

// Geist advance widths at 100px, for weight 400 and 600: ASCII from space, then the typographic marks below. Summed
// advances run about 3% wider than kerned text.
const CHARS = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~’‘“”–—£€×…→✓✗·";
const ADV: Record<400 | 600, number[]> = {
  400: [25,21,35,48,63,80,62,18,27,27,43,56,20,42,20,48,66,38,62,61,62,63,59,52,60,59,30,30,54,54,54,56,91,67,68,70,69,60,59,70,71,27,60,64,58,88,74,74,65,73,67,64,55,69,67,95,61,58,54,35,46,35,43,56,25,55,60,55,60,56,40,59,58,24,26,59,27,88,58,57,60,60,38,52,39,58,54,82,59,54,54,39,26,39,52,20,20,37,37,59,91,61,73,50,57,100,76,57,20],
  600: [24,24,38,55,66,82,68,19,31,31,42,57,22,42,22,51,68,43,64,64,64,66,62,54,64,62,31,31,55,55,55,58,94,71,70,72,71,62,60,73,72,29,62,67,59,90,75,76,66,76,69,67,58,70,71,99,66,61,58,38,49,38,45,56,27,58,62,58,62,59,43,62,60,27,31,63,30,89,60,60,62,62,41,55,43,60,58,84,63,57,57,40,28,40,52,23,23,43,43,59,91,64,75,53,65,100,76,57,22],
};
const WIDE = 70; // a character outside the table (accented, another script): as wide as a capital
const ADVANCE: Record<400 | 600, Map<string, number>> = {
  400: new Map([...CHARS].map((c, i) => [c, ADV[400][i]])),
  600: new Map([...CHARS].map((c, i) => [c, ADV[600][i]])),
};

/** Text width in px at a font size and weight. */
export function textWidth(text: string, px: number, weight: 400 | 600 = 400): number {
  const adv = ADVANCE[weight];
  let w = 0;
  for (const c of text) w += adv.get(c) ?? WIDE;
  return w * px / 100;
}

/** Lines `text` takes when wrapped at word breaks (spaces and hyphens) in `room` px. */
export function linesIn(text: string, room: number, px: number, weight: 400 | 600 = 400): number {
  const words = text.trim().split(/(?<=[\s-])/).filter(Boolean);
  if (!words.length) return 0;
  let lines = 1, line = 0;
  for (const word of words) {
    const w = textWidth(word, px, weight), bare = textWidth(word.trimEnd(), px, weight);
    if (line && line + bare > room) { lines += 1; line = 0; }
    line += w;
  }
  return lines;
}

// Table widths: full slide, and beside a side column (notes or a diagram).
const WIDTH = { full: 1664, split: 1051 } as const;
// components.css: a cell's value is 28px (600 beside a note: weighted wide for all), its note 23px.
const VALUE_PX = 28, NOTE_PX = 23, PAD_R = 28, FOCUS_PAD = 20;
// The label column: its longest label, its padding and an icon (16 more), between 12% and 40% of the table.
const ICON_EXTRA = 16, LABEL_MIN = .12, LABEL_MAX = .4;

const obj = (c: Cell | undefined) => (c && typeof c === "object" ? c : null);
const valueOf = (c: Cell | undefined) => plainOf(String(obj(c) ? obj(c)?.value ?? "" : c ?? ""));

/** The px each column's text has (its width less its padding), for a consulting table full width or beside a side column. */
export function columnRoom(t: Pick<Table, "columns" | "rows">, side: boolean): number[] {
  const W = WIDTH[side ? "split" : "full"], cols = t.columns, rows = t.rows.filter((r) => r.style !== "group"), n = cols.length;
  if (!n) return [];
  const pad = (j: number) => (j === n - 1 ? 0 : PAD_R) + (cols[j]?.focus ? FOCUS_PAD * (j === n - 1 ? 2 : 1) : 0);
  const data = cols.slice(1).map((_, i) => i + 1);
  // Each column's text on one line: its widest heading, value (600) or note.
  const need = data.map((j) => Math.max(textWidth(plainOf(cols[j]?.label ?? ""), VALUE_PX), ...rows.map((r) => {
    const c = r.cells?.[j];
    return Math.max(textWidth(valueOf(c), VALUE_PX, 600), textWidth(plainOf(obj(c)?.note ?? ""), NOTE_PX));
  })) + pad(j) + 2);
  // The label column's natural width is measured in an auto-layout table, which stretches columns whose text all fits
  // to fill the width, in proportion to that text.
  const icon = rows.some((r) => obj(r.cells?.[0])?.icon || obj(r.cells?.[0])?.logo) ? ICON_EXTRA : 0;
  const label = Math.max(0, ...rows.map((r) => textWidth(valueOf(r.cells?.[0]), VALUE_PX, 600))) + PAD_R + icon;
  const stretch = Math.max(1, W / (label + need.reduce((a, b) => a + b, 0)));
  const share = Math.min(LABEL_MAX, Math.max(LABEL_MIN, (label * stretch + 2) / W));
  // A column of bullets takes a double share (sizeTable); otherwise columns that would wrap at an equal share lean on
  // the ones that fit on one line.
  const bullets = new Set(data.filter((j) => rows.some((r) => obj(r.cells?.[j])?.bullets)));
  const shares = data.map((j) => (bullets.has(j) ? 2 : 1)), total = shares.reduce((a, b) => a + b, 0);
  const room = (1 - share) * W;
  let widths = data.map((_, i) => room * shares[i] / total);
  const fits = need.map((w, i) => w <= widths[i]);
  if (!bullets.size && fits.some((f) => !f)) {
    const spare = room - need.reduce((a, b) => a + b, 0);
    const short = need.reduce((a, w, i) => a + (fits[i] ? w : 0), 0), wrapping = fits.filter((f) => !f).length;
    widths = spare >= 0 ? need.map((w) => w + spare / data.length) : need.map((w, i) => (fits[i] ? w : (room - short) / wrapping));
  }
  return [share * W - PAD_R, ...widths.map((w, i) => w - pad(data[i]))];
}

/** Lines each text cell's note takes, per row and column (0: no note, or a note under a number or a mark). */
export function noteLines(t: Pick<Table, "columns" | "rows">, side: boolean): number[][] {
  const room = columnRoom(t, side), align = columnAlign(t);
  return t.rows.map((r) => (r.style === "group" ? [] : (r.cells || []).map((c, j) => {
    const note = obj(c)?.note;
    return note && align[j] === "text" ? linesIn(plainOf(note), room[j] ?? 0, NOTE_PX) : 0;
  })));
}

/** A row of one-line words, the table budget's unit, in px. */
export const ROW_PX = 51;

/** The height of a row holding a note under text, in px: padding, the value's lines, the note's lines (components.css). */
export function notedRowPx(t: Pick<Table, "columns" | "rows">, side: boolean, i: number): number | null {
  const lines = noteLines(t, side)[i] ?? [];
  if (!lines.some(Boolean)) return null;
  const room = columnRoom(t, side), r = t.rows[i];
  const value = Math.max(1, ...(r.cells || []).map((c, j) => linesIn(valueOf(c), room[j] ?? 0, VALUE_PX, 600)));
  return 40 + 33.6 * value + 6 + 31.05 * Math.max(...lines) + 1;
}

/** About how many characters of a note stay on one line in column `j` (at the measured average of 0.47 em). */
export function oneLineChars(t: Pick<Table, "columns" | "rows">, side: boolean, j: number): number {
  return Math.floor((columnRoom(t, side)[j] ?? 0) / (0.47 * NOTE_PX));
}
