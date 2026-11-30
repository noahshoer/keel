import { afterEach, describe, expect, it, vi } from "vitest";
import { openLayer } from "./layers";

const esc = (target: EventTarget = document.body) => {
  const e = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
};

const closers: Array<() => void> = [];
const open = (fn: () => void) => {
  const close = openLayer(fn);
  closers.push(close);
  return close;
};

afterEach(() => {
  for (const c of closers.splice(0)) c();
});

describe("layers", () => {
  it("calls only the top layer on Escape", () => {
    const a = vi.fn();
    const b = vi.fn();
    open(a);
    open(b);
    const e = esc();
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(true);
  });

  it("goes back to the one below after the top is removed", () => {
    const a = vi.fn();
    const b = vi.fn();
    open(a);
    const closeB = open(b);
    closeB();
    esc();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
  });

  it("removes a middle layer without touching the others", () => {
    const a = vi.fn();
    const b = vi.fn();
    const c = vi.fn();
    open(a);
    const closeB = open(b);
    open(c);
    closeB();
    esc();
    expect(c).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
  });

  it("does nothing on an empty stack and ignores other keys", () => {
    const outer = vi.fn();
    document.addEventListener("keydown", outer);
    esc();
    expect(outer).toHaveBeenCalledTimes(1);
    const a = vi.fn();
    open(a);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(a).not.toHaveBeenCalled();
    document.removeEventListener("keydown", outer);
  });

  it("removes its listener once the stack is empty", () => {
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    const close = open(() => {});
    open(() => {})();
    expect(add.mock.calls.filter(([t]) => t === "keydown")).toHaveLength(1);
    close();
    closers.length = 0;
    // the second layer's remover was called above; the first just now
    expect(remove.mock.calls.filter(([t]) => t === "keydown")).toHaveLength(1);
    const late = vi.fn();
    document.addEventListener("keydown", late);
    esc();
    expect(late).toHaveBeenCalled();
    document.removeEventListener("keydown", late);
    add.mockRestore();
    remove.mockRestore();
  });

  it("keeps an element handler below from acting when a layer took the key", () => {
    const el = document.createElement("input");
    document.body.append(el);
    const handler = vi.fn();
    el.addEventListener("keydown", handler);
    const layer = vi.fn();
    open(layer);
    esc(el);
    expect(layer).toHaveBeenCalledTimes(1);
    expect(handler).not.toHaveBeenCalled();
    el.remove();
  });

  it("removal twice is harmless", () => {
    const a = vi.fn();
    const close = open(a);
    close();
    close();
    esc();
    expect(a).not.toHaveBeenCalled();
  });

  it("ignores an Escape that ends an IME composition", () => {
    const a = vi.fn();
    open(a);
    const e = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
      isComposing: true,
    });
    document.body.dispatchEvent(e);
    expect(a).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });

  it("leaves a field outside a layer that names its element to the field's own Escape", () => {
    const card = document.createElement("form");
    const inCard = document.createElement("input");
    card.append(inCard);
    const search = document.createElement("input");
    document.body.append(card, search);
    const a = vi.fn();
    closers.push(openLayer(a, () => card));
    const own = vi.fn();
    search.addEventListener("keydown", own);
    esc(search);
    expect(a).not.toHaveBeenCalled();
    expect(own).toHaveBeenCalled();
    esc(inCard);
    expect(a).toHaveBeenCalledTimes(1);
    esc(document.body);
    expect(a).toHaveBeenCalledTimes(2);
    card.remove();
    search.remove();
  });
});
