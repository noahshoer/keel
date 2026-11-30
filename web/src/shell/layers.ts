// The things open over the page (a menu, a popover, a sheet, the add card, the
// settings screen) form a stack, and Escape closes only the top one. One
// `keydown` listener on the document, in the capture phase and present only
// while something is open, calls the top layer and stops the key there, so no
// handler on an element below acts on it too. With nothing open it does nothing,
// and the field-only handlers (a search box clearing) keep working.
//
// The order is the order layers open. Within one React commit a child's effect
// runs before its parent's; no layer here opens in the same commit as one
// above it, so that doesn't change the order.
import { type RefObject, useEffect, useRef } from "react";
import { FIELD } from "../gestures/sheet";

type Layer = { call: () => void; el: (() => Element | null) | undefined };
const stack: Layer[] = [];

function onKey(e: KeyboardEvent): void {
  // The Escape that ends an IME composition is the composition's.
  if (e.key !== "Escape" || e.isComposing) return;
  const top = stack[stack.length - 1];
  if (!top) return;
  const t = e.target;
  const el = top.el?.();
  // A text field outside a non-modal layer keeps its own Escape (clearing a search).
  if (el && t instanceof Element && t.closest(FIELD) && !el.contains(t)) return;
  e.preventDefault();
  e.stopPropagation();
  top.call();
}

/**
 * Puts a layer on the stack; the returned function takes it off (from anywhere in the stack).
 * `el`, for a layer that isn't modal (the add card beside the page), is its element: a key in a
 * text field outside it is left to that field.
 */
export function openLayer(onEscape: () => void, el?: () => Element | null): () => void {
  const layer: Layer = { call: onEscape, el };
  if (stack.length === 0) document.addEventListener("keydown", onKey, true);
  stack.push(layer);
  return () => {
    const at = stack.indexOf(layer);
    if (at < 0) return;
    stack.splice(at, 1);
    if (stack.length === 0) document.removeEventListener("keydown", onKey, true);
  };
}

/** While `active`, the component is a layer; Escape calls `onEscape` (the latest one given) when it's the top. */
export function useLayer(active: boolean, onEscape: () => void, el?: RefObject<Element | null>): void {
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => {
    if (!active) return;
    return openLayer(() => latest.current(), el && (() => el.current));
  }, [active, el]);
}
