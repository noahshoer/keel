// Where a tap on a formatted description falls in the text as typed.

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
