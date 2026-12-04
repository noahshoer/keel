import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, it, vi } from "vitest";
import { AddRow } from "./AddRow";

it("is a plain button with the plus and its label, and its own class beside the shared one", () => {
  render(<AddRow className="add-task-row" label="Add task" onClick={() => {}} />);
  const row = screen.getByRole("button", { name: "Add task" });
  expect(row.getAttribute("type")).toBe("button");
  expect(row.className).toBe("add-row add-task-row");
  expect(row.querySelector(".plus svg")).not.toBeNull();
});

it("passes a ref and other attributes through, so a drop zone can use it", () => {
  const ref = createRef<HTMLButtonElement>();
  render(<AddRow ref={ref} className="add-section-row" label="Add section" data-drop-zone="" />);
  expect(ref.current?.tagName).toBe("BUTTON");
  expect(ref.current?.hasAttribute("data-drop-zone")).toBe(true);
});

it("opens from the keyboard, being a button", () => {
  const onClick = vi.fn();
  render(<AddRow className="add-task-row" label="Add task" onClick={onClick} />);
  const row = screen.getByRole("button", { name: "Add task" });
  row.focus();
  expect(document.activeElement).toBe(row);
  fireEvent.click(row);
  expect(onClick).toHaveBeenCalledOnce();
});

it("left behind as a placeholder, it is out of reach", () => {
  render(<AddRow className="add-task-row" label="Add task" inert aria-hidden="true" />);
  const row = document.querySelector(".add-row") as HTMLElement;
  expect(row.hasAttribute("inert")).toBe(true);
  expect(row.getAttribute("aria-hidden")).toBe("true");
});
