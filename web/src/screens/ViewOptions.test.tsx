import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, it, vi } from "vitest";
import { ViewOptions, type ViewOptionsProps } from "./ViewOptions";

const setup = (over: Partial<ViewOptionsProps> = {}) => {
  const props: ViewOptionsProps = {
    button: createRef<HTMLButtonElement>(),
    arrange: { filter: null, sort: null },
    completed: { shown: false },
    panelOpen: false,
    onClosePanel: vi.fn(),
    onFilter: vi.fn(),
    onSort: vi.fn(),
    onToggleCompleted: vi.fn(),
    ...over,
  };
  render(<ViewOptions {...props} />);
  return props;
};
const button = () => screen.getByRole("button", { name: "View options" });
const open = () => fireEvent.click(button());
const items = () =>
  [
    ...(screen.queryByRole("menu", { name: "View options" })?.querySelectorAll('[role^="menuitem"]') ?? []),
  ].map((i) => i.getAttribute("aria-label") ?? i.textContent);

it("is one menu button, tinted only while the page is filtered or sorted", () => {
  setup();
  expect(button().getAttribute("aria-haspopup")).toBe("menu");
  expect(button().getAttribute("aria-expanded")).toBe("false");
  expect(button().classList.contains("on")).toBe(false);
});

it("is tinted with a filter or a sort set", () => {
  setup({ arrange: { filter: "p1", sort: null } });
  expect(button().classList.contains("on")).toBe(true);
});

it("offers Filter, Sort and Show completed on a page with all three", () => {
  setup();
  open();
  expect(button().getAttribute("aria-expanded")).toBe("true");
  expect(items()).toEqual(["Filter", "Sort", "Show completed"]);
  const toggle = screen.getByRole("menuitemcheckbox", { name: "Show completed" });
  expect(toggle.getAttribute("aria-checked")).toBe("false");
});

it("says what is set: the filter's query and the sort's summary, with a check", () => {
  setup({ arrange: { filter: "p1 & today", sort: "Due date (latest first)" }, completed: { shown: true } });
  open();
  expect(items()).toEqual(["Filter, p1 & today", "Sort, Due date (latest first)", "Show completed"]);
  for (const name of ["Filter, p1 & today", "Sort, Due date (latest first)"])
    expect(screen.getByRole("menuitem", { name }).querySelector(".menu-check")).not.toBeNull();
  expect(screen.getByRole("menuitemcheckbox").getAttribute("aria-checked")).toBe("true");
});

it("leaves out Show completed where the page has no completed list (Upcoming, a saved filter)", () => {
  setup({ completed: null });
  open();
  expect(items()).toEqual(["Filter", "Sort"]);
});

it("leaves out Filter and Sort where the page has nothing to arrange", () => {
  setup({ arrange: null });
  open();
  expect(items()).toEqual(["Show completed"]);
});

it("each item does its thing and closes the menu", () => {
  for (const [name, handler] of [
    ["Filter", "onFilter"],
    ["Sort", "onSort"],
    ["Show completed", "onToggleCompleted"],
  ] as const) {
    const props = setup();
    open();
    fireEvent.click(screen.getByRole(name === "Show completed" ? "menuitemcheckbox" : "menuitem", { name }));
    expect(props[handler]).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
    document.body.innerHTML = "";
  }
});

it("a second tap and Escape close it, and the focus goes back to the button", () => {
  setup();
  open();
  open();
  expect(screen.queryByRole("menu")).toBeNull();
  open();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(button());
});

it("with a filter or sort panel open, a tap closes the panel instead of opening the menu", () => {
  const props = setup({ panelOpen: true });
  open();
  expect(props.onClosePanel).toHaveBeenCalledOnce();
  expect(screen.queryByRole("menu")).toBeNull();
});

it("hands its button to the page, for the sheets to hang from and return the focus to", () => {
  const props = setup();
  expect(props.button.current).toBe(button());
});

it("stays expanded while the filter or sort panel it opened is up", () => {
  setup({ panelOpen: true });
  expect(button().getAttribute("aria-expanded")).toBe("true");
});

it("tells VoiceOver what's set, as the tint shows it", () => {
  setup({ arrange: { filter: "p1", sort: "Priority" } });
  const id = button().getAttribute("aria-describedby");
  expect(id && document.getElementById(id)?.textContent).toBe("Filter: p1. Sort: Priority.");
});

it("has no description on an untouched page", () => {
  setup();
  expect(button().hasAttribute("aria-describedby")).toBe(false);
});
