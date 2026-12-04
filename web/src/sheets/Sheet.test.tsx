import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AnchoredPopup } from "../shell/AnchoredPopup";
import { setWidth } from "../test/touch";
import { Sheet } from "./Sheet";

beforeEach(() => {
  vi.useFakeTimers();
  setWidth(390);
});
afterEach(() => {
  vi.useRealTimers();
});

const renderSheet = (leading?: { label: string; name?: string; run: () => void; closes?: boolean }) => {
  const onClose = vi.fn<() => void>();
  render(
    <Sheet title="Filter Today" leading={leading} onClose={onClose}>
      <p>Body</p>
    </Sheet>,
  );
  return onClose;
};

it("has a grabber, its title as the dialog's name, the leading action and Done", () => {
  renderSheet({ label: "Reset", name: "Reset to default", run: () => {} });
  const dialog = screen.getByRole("dialog", { name: "Filter Today" });
  expect(dialog.getAttribute("aria-modal")).toBe("true");
  expect(dialog.querySelector(".sheet-grabber")).not.toBeNull();
  const buttons = [...dialog.querySelectorAll(".sheet-head button")].map((b) => b.textContent);
  expect(buttons).toEqual(["Reset", "Done"]);
  expect(screen.getByRole("button", { name: "Reset to default" })).toBeTruthy();
});

it("Done, the scrim and Escape each close it once", () => {
  for (const how of ["done", "scrim", "escape"] as const) {
    const onClose = renderSheet();
    if (how === "done") fireEvent.click(screen.getByRole("button", { name: "Done" }));
    if (how === "scrim") fireEvent.click(document.querySelector(".sheet-scrim") as Element);
    if (how === "escape") fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.keyDown(document, { key: "Escape" });
    vi.runAllTimers();
    expect(onClose, how).toHaveBeenCalledTimes(1);
    cleanup();
  }
});

it("a leading action that closes runs, then closes; one that doesn't only runs", () => {
  const run = vi.fn();
  let onClose = renderSheet({ label: "Clear", run, closes: true });
  fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  vi.runAllTimers();
  expect(run).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
  cleanup();
  onClose = renderSheet({ label: "Reset", run });
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  vi.runAllTimers();
  expect(run).toHaveBeenCalledTimes(2);
  expect(onClose).not.toHaveBeenCalled();
});

it("a tap inside the sheet doesn't close it", () => {
  const onClose = renderSheet();
  fireEvent.click(screen.getByText("Body"));
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
});

it("takes focus as it opens unless something in it has, and hands it back when it goes", () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const onClose = vi.fn();
  const { unmount } = render(
    <Sheet title="Reminders" onClose={onClose}>
      <p>Body</p>
    </Sheet>,
  );
  const dialog = screen.getByRole("dialog", { name: "Reminders" });
  expect(dialog.contains(document.activeElement)).toBe(true);
  unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});

it("leaves the focus on a field that took it inside the sheet", () => {
  render(
    <Sheet title="Filter" onClose={() => {}}>
      {/* biome-ignore lint/a11y/noAutofocus: the filter field focuses itself as it opens. */}
      <input aria-label="Query" autoFocus />
    </Sheet>,
  );
  expect(document.activeElement).toBe(screen.getByLabelText("Query"));
});

export function MenuOverSheet({ onClose }: { onClose: () => void }) {
  const at = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(true);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button ref={at} type="button">
        opener
      </button>
      <Sheet title="Sheet" onClose={onClose}>
        <p>Body</p>
      </Sheet>
      {open ? (
        <AnchoredPopup anchor={at} close={close} className="popover menu" role="menu" aria-label="Over">
          <span>menu</span>
        </AnchoredPopup>
      ) : null}
    </>
  );
}

it("Escape closes a menu open over the sheet first, then the sheet", () => {
  const onClose = vi.fn<() => void>();
  render(<MenuOverSheet onClose={onClose} />);
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(screen.queryByRole("menu")).toBeNull();
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "Sheet" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "Escape" });
  vi.runAllTimers();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("Tab from the last stop wraps to the first (Done); Shift+Tab from Done goes to the last", () => {
  render(
    <Sheet title="Pick" onClose={() => {}}>
      <button type="button">One</button>
      <button type="button" disabled>
        Off
      </button>
      <button type="button">Two</button>
    </Sheet>,
  );
  const dialog = screen.getByRole("dialog", { name: "Pick" });
  const done = screen.getByRole("button", { name: "Done" });
  const two = screen.getByRole("button", { name: "Two" });
  two.focus();
  expect(fireEvent.keyDown(two, { key: "Tab" })).toBe(false);
  expect(document.activeElement).toBe(done);
  expect(fireEvent.keyDown(done, { key: "Tab", shiftKey: true })).toBe(false);
  expect(document.activeElement).toBe(two);
  // Inside, the browser moves it.
  const one = screen.getByRole("button", { name: "One" });
  one.focus();
  expect(fireEvent.keyDown(one, { key: "Tab" })).toBe(true);
  // From the dialog itself.
  dialog.focus();
  fireEvent.keyDown(dialog, { key: "Tab" });
  expect(document.activeElement).toBe(done);
});

/** A sheet with a child portaled out of it, as a menu over the sheet is. */
export function WithPortal({ out }: { out: HTMLElement }) {
  return (
    <Sheet title="Pick" onClose={() => {}}>
      <button type="button">One</button>
      {createPortal(<button type="button">In a menu</button>, out)}
    </Sheet>
  );
}

it("leaves Tab alone when it comes from a portaled child outside the sheet (a menu over it)", () => {
  const out = document.createElement("div");
  document.body.append(out);
  render(<WithPortal out={out} />);
  const item = screen.getByRole("button", { name: "In a menu" });
  item.focus();
  expect(fireEvent.keyDown(item, { key: "Tab" })).toBe(true);
  expect(document.activeElement).toBe(item);
  out.remove();
});
