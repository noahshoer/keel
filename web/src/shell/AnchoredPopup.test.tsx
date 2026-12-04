import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, it, vi } from "vitest";
import { AnchoredMenu, AnchoredPopup } from "./AnchoredPopup";

const anchor = () => {
  const ref = createRef<HTMLButtonElement>();
  render(
    <button ref={ref} type="button">
      opener
    </button>,
  );
  return ref;
};

it("draws its box on the body, with the attributes it's given", () => {
  const at = anchor();
  const onClick = vi.fn();
  const { container } = render(
    <AnchoredPopup
      anchor={at}
      close={() => {}}
      className="popover menu"
      role="dialog"
      aria-label="Pick"
      onClick={onClick}
    >
      <span>inside</span>
    </AnchoredPopup>,
  );
  const box = screen.getByRole("dialog", { name: "Pick" });
  expect(box.parentElement).toBe(document.body);
  expect(container.contains(box)).toBe(false);
  expect(box.className).toBe("popover menu");
  expect(box.textContent).toBe("inside");
  fireEvent.click(box);
  expect(onClick).toHaveBeenCalledOnce();
});

it("hangs from its anchor and closes as useAnchoredPopup does: Escape, a tap outside, a scroll", () => {
  const at = anchor();
  const close = vi.fn();
  render(
    <AnchoredPopup anchor={at} close={close} className="popover" role="dialog" aria-label="P">
      x
    </AnchoredPopup>,
  );
  expect(screen.getByRole("dialog").style.position).toBe("fixed");
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.click(document.body);
  fireEvent.scroll(window);
  expect(close).toHaveBeenCalledTimes(3);
});

it("stays open on a scroll when told", () => {
  const at = anchor();
  const close = vi.fn();
  render(
    <AnchoredPopup anchor={at} close={close} closeOnScroll={false} className="popover">
      x
    </AnchoredPopup>,
  );
  fireEvent.scroll(window);
  expect(close).not.toHaveBeenCalled();
});

it("a tap on its toggle doesn't count as outside", () => {
  const at = anchor();
  const close = vi.fn();
  render(
    <AnchoredPopup anchor={at} toggle={at} close={close} className="popover">
      x
    </AnchoredPopup>,
  );
  fireEvent.click(at.current as HTMLElement);
  expect(close).not.toHaveBeenCalled();
});

it("AnchoredMenu is a MenuList of the given items in the box", () => {
  const at = anchor();
  const run = vi.fn();
  render(
    <AnchoredMenu
      anchor={at}
      close={() => {}}
      className="popover menu action-menu"
      label="Things"
      items={[{ kind: "action", label: "Do it", icon: null, run }]}
    />,
  );
  const menu = screen.getByRole("menu", { name: "Things" });
  expect(menu.parentElement?.className).toBe("popover menu action-menu");
  fireEvent.click(screen.getByRole("menuitem", { name: "Do it" }));
  expect(run).toHaveBeenCalledOnce();
});

it("a tap outside a plain popup reaches what's underneath, and one outside a menu doesn't", () => {
  const at = anchor();
  const under = vi.fn();
  const { rerender } = render(
    <>
      <button type="button" onClick={under}>
        under
      </button>
      <AnchoredPopup anchor={at} close={() => {}} className="popover">
        x
      </AnchoredPopup>
    </>,
  );
  fireEvent.click(screen.getByRole("button", { name: "under" }));
  expect(under).toHaveBeenCalledOnce();
  rerender(
    <>
      <button type="button" onClick={under}>
        under
      </button>
      <AnchoredMenu anchor={at} close={() => {}} className="popover" label="M" items={[]} />
    </>,
  );
  fireEvent.click(screen.getByRole("button", { name: "under" }));
  expect(under).toHaveBeenCalledOnce();
});
