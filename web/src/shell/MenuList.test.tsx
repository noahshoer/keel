import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { MenuList } from "./MenuList";
import type { MenuAction } from "./menu";

const items = (over: Partial<Record<string, () => void>> = {}, on = false): MenuAction[] => [
  { kind: "destructive", label: "Delete", icon: <i data-icon="trash" />, run: over["del"] ?? (() => {}) },
  { kind: "action", label: "Streak", icon: <i data-icon="fire" />, run: () => {} },
  {
    kind: "toggle",
    label: "Done with sub-tasks",
    icon: <i />,
    checked: on,
    run: over["toggle"] ?? (() => {}),
  },
];

it("draws a menu of items in order, the destructive one last after a divider", () => {
  const { container } = render(<MenuList label="Task options" items={items()} close={() => {}} />);
  const menu = screen.getByRole("menu", { name: "Task options" });
  expect([...menu.children].map((c) => c.getAttribute("role") ?? c.className)).toEqual([
    "menuitem",
    "menuitemcheckbox",
    "menu-divider",
    "menuitem",
  ]);
  expect(menu.lastElementChild?.className).toBe("menu-item danger");
  expect(menu.lastElementChild?.querySelector(".menu-icon [data-icon=trash]")).not.toBeNull();
  expect(screen.getByRole("separator").tagName).toBe("HR");
  expect(container.querySelectorAll(".menu-divider")).toHaveLength(1);
});

it("a toggle says whether it's on, and shows the check only when it is", () => {
  const { rerender } = render(<MenuList label="m" items={items({}, false)} close={() => {}} />);
  const toggle = screen.getByRole("menuitemcheckbox", { name: "Done with sub-tasks" });
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  expect(toggle.querySelector(".menu-check")).toBeNull();
  rerender(<MenuList label="m" items={items({}, true)} close={() => {}} />);
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(toggle.querySelector(".menu-check")).not.toBeNull();
});

it("runs an item on a click", () => {
  const del = vi.fn();
  render(<MenuList label="m" items={items({ del })} close={() => {}} />);
  fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
  expect(del).toHaveBeenCalledOnce();
});

it("focuses the first item as it opens; arrows move, wrapping; Tab closes", () => {
  const close = vi.fn();
  render(<MenuList label="m" items={items()} close={close} />);
  const [streak, toggle, del] = [
    screen.getByRole("menuitem", { name: "Streak" }),
    screen.getByRole("menuitemcheckbox"),
    screen.getByRole("menuitem", { name: "Delete" }),
  ];
  expect(document.activeElement).toBe(streak);
  fireEvent.keyDown(streak, { key: "ArrowDown" });
  expect(document.activeElement).toBe(toggle);
  fireEvent.keyDown(toggle, { key: "End" });
  expect(document.activeElement).toBe(del);
  fireEvent.keyDown(del, { key: "ArrowDown" });
  expect(document.activeElement).toBe(streak);
  fireEvent.keyDown(streak, { key: "ArrowUp" });
  expect(document.activeElement).toBe(del);
  fireEvent.keyDown(del, { key: "Tab" });
  expect(close).toHaveBeenCalledOnce();
});

// biome-ignore lint/style/useComponentExportOnlyModules: a test probe, never hot-reloaded.
function Opener() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)}>
        More
      </button>
      {open ? <MenuList label="m" items={items()} close={() => setOpen(false)} /> : null}
    </>
  );
}

it("hands the focus back to what opened it when it closes", () => {
  render(<Opener />);
  const more = screen.getByText("More");
  more.focus();
  fireEvent.click(more);
  expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Streak" }));
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Tab" });
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(more);
});

it("two items with the same label are still two items", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const run = () => {};
  render(
    <MenuList
      label="m"
      items={[
        { kind: "action", label: "Same", icon: null, run },
        { kind: "action", label: "Same", icon: null, run },
      ]}
      close={() => {}}
    />,
  );
  expect(screen.getAllByRole("menuitem")).toHaveLength(2);
  expect(error).not.toHaveBeenCalled();
  error.mockRestore();
});

it("an item's hint sits under its label and is part of its name; a set action shows the check without aria-checked", () => {
  render(
    <MenuList
      label="View options"
      items={[
        { kind: "action", label: "Filter", hint: "p1 & today", checked: true, icon: <i />, run: () => {} },
      ]}
      close={() => {}}
    />,
  );
  const item = screen.getByRole("menuitem", { name: "Filter, p1 & today" });
  expect(item.querySelector(".menu-label .menu-hint")?.textContent).toBe("p1 & today");
  expect(item.querySelector(".menu-check")).not.toBeNull();
  expect(item.hasAttribute("aria-checked")).toBe(false);
});
