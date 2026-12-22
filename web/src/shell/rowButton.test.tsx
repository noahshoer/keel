import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { createPortal } from "react-dom";
import { expect, it, vi } from "vitest";
import { rowButton } from "./rowButton";

function show() {
  const open = vi.fn();
  render(
    <div {...rowButton(open)}>
      Home
      {createPortal(<button type="button">Edit</button>, document.body)}
    </div>,
  );
  return { open, row: screen.getByRole("button", { name: "Home" }) };
}

it("Tab reaches the row, and a click, Enter or Space opens it", () => {
  const { open, row } = show();
  expect(row.tabIndex).toBe(0);
  fireEvent.click(row);
  fireEvent.keyDown(row, { key: "Enter" });
  fireEvent.keyDown(row, { key: " " });
  expect(open).toHaveBeenCalledTimes(3);
});

it("Space doesn't scroll the list too", () => {
  const { row } = show();
  const space = createEvent.keyDown(row, { key: " " });
  fireEvent(row, space);
  expect(space.defaultPrevented).toBe(true);
});

it("other keys, and a key held down, open nothing", () => {
  const { open, row } = show();
  fireEvent.keyDown(row, { key: "a" });
  fireEvent.keyDown(row, { key: "Enter", repeat: true });
  expect(open).not.toHaveBeenCalled();
});

it("a key in the row's menu is the menu's, not the row's", () => {
  const { open } = show();
  fireEvent.keyDown(screen.getByRole("button", { name: "Edit" }), { key: "Enter" });
  expect(open).not.toHaveBeenCalled();
});
