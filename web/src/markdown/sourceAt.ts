// Where a tap on a formatted description falls in the text as typed.
import type { MarkdownLine } from "../bindings";
import type { Point } from "./richLines";

/** The place in the typed text (UTF-16 units) of an offset into one of the drawn runs (`data-at`); null outside them. */
export function sourceOffset(node: Node | null, offset: number): number | null {
  if (node?.nodeType !== Node.TEXT_NODE) return null;
  const at = node.parentElement?.closest("[data-at]")?.getAttribute("data-at");
  return at == null ? null : Number(at) + offset;
}

/** The place in the typed text under a point on the page, or null when no text is there. */
export function sourceAt(x: number, y: number): number | null {
  // Older WebKit only has caretRangeFromPoint.
  if (typeof document.caretPositionFromPoint === "function") {
    const caret = document.caretPositionFromPoint(x, y);
    return caret === null ? null : sourceOffset(caret.offsetNode, caret.offset);
  }
  const range = document.caretRangeFromPoint?.(x, y) ?? null;
  return range === null ? null : sourceOffset(range.startContainer, range.startOffset);
}

/** Where a place in the typed text is in the lines being edited (`markdownForEditing`), which leave out the marks. */
export function editingPoint(lines: MarkdownLine[], source: number): Point {
  let best: Point = { line: 0, offset: 0 };
  for (const [line, { runs }] of lines.entries()) {
    let offset = 0;
    for (const run of runs) {
      if (run.at > source) return best;
      best = { line, offset: offset + Math.min(source - run.at, run.text.length) };
      offset += run.text.length;
    }
  }
  return best;
}
