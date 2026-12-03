/* The frames a diagram is drawn in, in slide px, and its text sizes. Measured on the review page at full size
   (2026-12-03): the body of a slide with no caption and no takeaway, and the side column beside a table. A caption
   or a takeaway takes its own height from the body, so the frame a slide draws in is the base frame less what it
   carries (frameOf). The renderer draws the frame 1:1, so the sizes the agent writes with are the sizes it gets. */
import type { Slide, Style } from "../types.js";

export interface Size { w: number; h: number }
/** Font sizes of a diagram's text classes, in frame px. */
export interface DiagramEm { title: number; line: number; label: number }
export interface DiagramFrames {
  /** The whole body of a diagram slide. */
  full: Size;
  /** The side column beside a table (a third of the body). */
  side: Size;
  /** What a caption (or, beside a table, the head row of caption and heading) takes from the frame's height. */
  caption: number;
  /** What a takeaway and the gap above it take from the frame's height. */
  takeaway: number;
}

export const DIAGRAM_FRAMES: Record<Style, DiagramFrames> = {
  consulting: { full: { w: 1664, h: 641 }, side: { w: 525, h: 641 }, caption: 76, takeaway: 103 },
  pitch: { full: { w: 1664, h: 559 }, side: { w: 525, h: 559 }, caption: 81, takeaway: 115 },
};

/** components.css repeats these per style; a browser test compares the computed sizes against them. */
export const DIAGRAM_EM: Record<Style, DiagramEm> = {
  consulting: { title: 24, line: 20, label: 20 },
  pitch: { title: 28, line: 22, label: 22 },
};

/** A doc figure's frame and text sizes, in canvas px. A doc draws its canvas at half size (docs/figure.ts DOC_SCALE) and
    the 720px measure holds a 1440px canvas, so a diagram drawn 1440 wide reads at the doc's own sizes (title 17, text
    15, labels 13, as components.css "Doc figures" sets them) and scales down below that. `frame.h` is the most it may
    use; the figure takes only the height drawn. */
export const DIAGRAM_DOC: { frame: Size; em: DiagramEm } = { frame: { w: 1440, h: 800 }, em: { title: 34, line: 30, label: 26 } };

/** The frame a slide's diagram is drawn in: the full body, or the side column beside a table; less the caption (or
    the side's head row) and the takeaway the slide carries. */
export function frameOf(s: Pick<Slide, "template" | "caption" | "notesTitle" | "takeaway">, style: Style): Size {
  const f = DIAGRAM_FRAMES[style], side = s.template !== "diagram", base = side ? f.side : f.full;
  const head = side ? !!(s.caption || s.notesTitle) : !!s.caption;
  return { w: base.w, h: base.h - (head ? f.caption : 0) - (s.takeaway ? f.takeaway : 0) };
}
