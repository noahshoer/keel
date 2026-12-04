import { fireEvent, render } from "@testing-library/react";
import { useCallback, useRef, useState } from "react";
import { expect, it, vi } from "vitest";
import { useAnchoredPopup } from "./useAnchoredPopup";

// biome-ignore lint/style/useComponentExportOnlyModules: a test harness, never hot-reloaded.
function Probe({
  close,
  closeOnScroll,
  layoutKey,
  onPlace,
}: {
  close: () => void;
  closeOnScroll?: boolean;
  layoutKey?: unknown;
  onPlace?: () => void;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  useAnchoredPopup({
    anchor,
    popup,
    close,
    ...(closeOnScroll === undefined ? {} : { closeOnScroll }),
    layoutKey,
  });
  return (
    <>
      <button ref={anchor} type="button">
        a
      </button>
      <div
        ref={(el) => {
          popup.current = el;
          if (el)
            el.getBoundingClientRect = () => {
              onPlace?.();
              return new DOMRect();
            };
        }}
      >
        p
      </div>
    </>
  );
}

it("closes on a scroll by default", () => {
  const close = vi.fn();
  render(<Probe close={close} />);
  fireEvent.scroll(window);
  expect(close).toHaveBeenCalled();
});

it("stays open while its own content scrolls (a tall menu at the largest text size)", () => {
  const close = vi.fn();
  const { getByText } = render(<Probe close={close} />);
  fireEvent.scroll(getByText("p"));
  expect(close).not.toHaveBeenCalled();
  fireEvent.scroll(window);
  expect(close).toHaveBeenCalled();
});

it("stays open on a scroll when told not to", () => {
  const close = vi.fn();
  render(<Probe close={close} closeOnScroll={false} />);
  fireEvent.scroll(window);
  expect(close).not.toHaveBeenCalled();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(close).toHaveBeenCalled();
});

it("is placed again when the layout key changes", () => {
  const onPlace = vi.fn();
  const close = vi.fn();
  const { rerender } = render(<Probe close={close} layoutKey={1} onPlace={onPlace} />);
  const before = onPlace.mock.calls.length;
  rerender(<Probe close={close} layoutKey={1} onPlace={onPlace} />);
  expect(onPlace.mock.calls.length).toBe(before);
  rerender(<Probe close={close} layoutKey={2} onPlace={onPlace} />);
  expect(onPlace.mock.calls.length).toBeGreaterThan(before);
});

it("is placed again when the window is resized, and not once it's gone", () => {
  const onPlace = vi.fn();
  const close = vi.fn();
  const { unmount } = render(<Probe close={close} onPlace={onPlace} />);
  const before = onPlace.mock.calls.length;
  fireEvent(window, new Event("resize"));
  expect(onPlace.mock.calls.length).toBeGreaterThan(before);
  unmount();
  const after = onPlace.mock.calls.length;
  fireEvent(window, new Event("resize"));
  expect(onPlace.mock.calls.length).toBe(after);
});

// HIG: the first tap outside a menu only dismisses it; it never acts on what's underneath.
// biome-ignore lint/style/useComponentExportOnlyModules: a test harness, never hot-reloaded.
function Over({ onUnder }: { onUnder: () => void }) {
  const [open, setOpen] = useState(true);
  const anchor = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" data-testid="under" onClick={onUnder}>
        under
      </button>
      <button ref={anchor} type="button">
        a
      </button>
      {open ? <Menu anchor={anchor} popup={popup} close={close} /> : null}
    </>
  );
}
// biome-ignore lint/style/useComponentExportOnlyModules: a test harness, never hot-reloaded.
function Menu({
  anchor,
  popup,
  close,
}: {
  anchor: React.RefObject<HTMLElement | null>;
  popup: React.RefObject<HTMLDivElement | null>;
  close: () => void;
}) {
  useAnchoredPopup({ anchor, popup, close, swallowOutside: true });
  return (
    <div ref={popup} role="menu">
      m
    </div>
  );
}

it("a click outside closes the menu and doesn't reach what's underneath", () => {
  const onUnder = vi.fn();
  const { getByTestId, queryByRole } = render(<Over onUnder={onUnder} />);
  fireEvent.click(getByTestId("under"));
  expect(queryByRole("menu")).toBeNull();
  expect(onUnder).not.toHaveBeenCalled();
  fireEvent.click(getByTestId("under"));
  expect(onUnder).toHaveBeenCalledOnce();
});

it("a touch outside closes the menu and the click that follows it is swallowed once", () => {
  const onUnder = vi.fn();
  const { getByTestId, queryByRole } = render(<Over onUnder={onUnder} />);
  fireEvent.touchStart(getByTestId("under"));
  expect(queryByRole("menu")).toBeNull();
  fireEvent.click(getByTestId("under"));
  expect(onUnder).not.toHaveBeenCalled();
  fireEvent.click(getByTestId("under"));
  expect(onUnder).toHaveBeenCalledOnce();
});

it("a touch that scrolls closes the menu but swallows no later click", () => {
  const onUnder = vi.fn();
  const { getByTestId } = render(<Over onUnder={onUnder} />);
  fireEvent.touchStart(getByTestId("under"));
  fireEvent.touchMove(getByTestId("under"));
  fireEvent.click(getByTestId("under"));
  expect(onUnder).toHaveBeenCalledOnce();
});
