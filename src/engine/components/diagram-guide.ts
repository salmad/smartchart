/* How to draw a diagram: the prompt side of the thin harness. Built from the vocabulary and limits the checks enforce,
   so the two never drift. It rides on the diagram card (get_template diagram, and the in-app agent's card) and on the
   doc's diagram figure card; the frames and text sizes per style are the card's first rules (slides/schema.ts). */
import { DIAGRAM_CLASSES, DIAGRAM_REFUSED } from "./diagram-svg.js";
import { AVG_CHAR, DIAGRAM_LIMITS, TEXT_PAD } from "./diagram-geometry.js";

export const DIAGRAM_GUIDE: readonly string[] = [
  "Write SVG contents only, no <svg> element: Occam sets the frame and draws it 1:1, so coordinates are pixels at the text sizes given. Keep every part inside the frame.",
  "A box: <g class=\"box\"><rect x y width height rx=\"6\"/><text class=\"title\">Name</text><text class=\"line\">one short line</text></g>. A group: <g class=\"group\"> with its rect (rx=\"12\") as the frame, its title text at the top left, its boxes inside the rect. A lane: <g class=\"lane\"><rect/><text class=\"label\">Owner</text></g>, one full-width row per owner. A legend: <g class=\"legend\"> with 18×18 rect swatches carrying the tone they explain, each followed by a label text.",
  `Text: give dominant-baseline="central" and y at the text's middle; text-anchor="middle" centres it on x. A text is about characters × ${AVG_CHAR} × its size wide: size each box from its longest text plus ${TEXT_PAD}px or more each side. Boxes of one kind share a size (a title alone about 64–72 high, a title and a line about 92).`,
  "Links: <path class=\"link\" d=\"M… L…\"/> with M, L, H and V only, bending at right angles. A link starts and ends within 4px of the edge of the part it joins, never runs through a box, and crosses a group's frame only where it starts or ends there (from outside, end on the frame). `link both` is two-way, `link plain` has no head (tree branches), `link dashed` a feedback or optional path. One direction of flow; a cycle is a return link, never a ring.",
  "Labels: <text class=\"label\"> in clear space beside its line, never on a box, a link or another label; also free annotations. An `op` text (− × + ÷) sits beside a branch's junction.",
  "Colour: neutral by default. `tone-focus` on the one box or group the title is about; `tone-2` and `tone-3` as quiet companions; two or more tones need a legend.",
  `Patterns: layers (full-width groups stacked, a labelled hand-off between them); lanes (one row per owner, steps left to right); a tree (root on the left, children to the right, plain links, an op at each junction); a process in a frame (inputs outside on the left, steps inside a group, the output on the right, a dashed return link below); a hub (one box in the middle, links out at right angles). At most ${DIAGRAM_LIMITS.boxes} boxes and ${DIAGRAM_LIMITS.links} links: split a bigger idea over two slides.`,
  `Classes only from: ${DIAGRAM_CLASSES.join(", ")}. Refused: ${DIAGRAM_REFUSED.join(", ")}, curves and any other element or attribute: the look comes from the classes.`,
];
