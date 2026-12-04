import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import type { Arrangement } from "../bindings";
import { sortChoices } from "../core";
import { loadCoreForTests } from "../test/wasm";
import { ArrangePanel } from "./ArrangePanel";
import { SortSheet } from "./SortSheet";

beforeAll(() => {
  loadCoreForTests();
});

const base: Arrangement = { filter: "", groups: [], order: [] };
const name = (field: string) => {
  const c = sortChoices().find((x) => x.field === field);
  if (!c) throw new Error(field);
  return c;
};
const sheet = (arrangement: Arrangement) => {
  const onChange = vi.fn();
  render(<SortSheet arrangement={arrangement} onChange={onChange} />);
  return onChange;
};

it("Add group lists only unused fields and picking one appends it", () => {
  const label = name("label");
  const onChange = sheet({ ...base, groups: ["project"] });
  fireEvent.click(screen.getByRole("button", { name: "Add group" }));
  expect(screen.queryByRole("button", { name: name("project").name })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: label.name }));
  expect(onChange).toHaveBeenCalledWith({ ...base, groups: ["project", "label"] });
});

it("Add order appends ascending", () => {
  const onChange = sheet(base);
  fireEvent.click(screen.getByRole("button", { name: "Add order" }));
  fireEvent.click(screen.getByRole("button", { name: name("due_date").name }));
  expect(onChange).toHaveBeenCalledWith({ ...base, order: [{ field: "due_date", reversed: false }] });
});

const dirButton = (field: string) =>
  screen.getByRole("button", { name: new RegExp(`^${name(field).name} order`) });

it("the direction button shows keel-core's label and opens a menu with both directions", () => {
  const date = name("due_date");
  const onChange = sheet({ ...base, order: [{ field: "due_date", reversed: false }] });
  const btn = dirButton("due_date");
  expect(btn.textContent).toContain(date.order_label);
  expect(btn.getAttribute("aria-haspopup")).toBe("menu");
  fireEvent.click(btn);
  expect(btn.getAttribute("aria-expanded")).toBe("true");
  const items = screen.getAllByRole("menuitemcheckbox");
  expect(items.map((i) => i.textContent)).toEqual([date.order_label, date.reversed_label]);
  expect(items.map((i) => i.getAttribute("aria-checked"))).toEqual(["true", "false"]);
  fireEvent.click(items[1] as HTMLElement);
  expect(onChange).toHaveBeenCalledWith({ ...base, order: [{ field: "due_date", reversed: true }] });
  expect(screen.queryByRole("menu")).toBeNull();
});

it("picking the direction it already has changes nothing", () => {
  const onChange = sheet({ ...base, order: [{ field: "due_date", reversed: false }] });
  fireEvent.click(dirButton("due_date"));
  fireEvent.click(screen.getAllByRole("menuitemcheckbox")[0] as HTMLElement);
  expect(onChange).not.toHaveBeenCalled();
});

it("shows the reversed label when reversed", () => {
  sheet({ ...base, order: [{ field: "due_date", reversed: true }] });
  expect(dirButton("due_date").textContent).toContain(name("due_date").reversed_label);
});

it("Escape closes the direction menu and not the sheet around it", async () => {
  const onClose = vi.fn();
  render(
    <ArrangePanel
      title="Sort"
      leading={{ label: "Reset", run: vi.fn() }}
      anchor={{ current: document.body }}
      onClose={onClose}
    >
      <SortSheet
        arrangement={{ ...base, order: [{ field: "due_date", reversed: false }] }}
        onChange={vi.fn()}
      />
    </ArrangePanel>,
  );
  fireEvent.click(dirButton("due_date"));
  const item = screen.getAllByRole("menuitemcheckbox")[0] as HTMLElement;
  fireEvent.keyDown(item, { key: "Escape" });
  expect(screen.queryByRole("menu")).toBeNull();
  await new Promise((r) => setTimeout(r, 500));
  expect(onClose).not.toHaveBeenCalled();
  // A second Escape, from anywhere, closes the sheet.
  fireEvent.keyDown(document.body, { key: "Escape" });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});

it("remove works for groups and orders", () => {
  const onChange = sheet({ ...base, groups: ["project"], order: [{ field: "due_date", reversed: false }] });
  fireEvent.click(screen.getByLabelText(`Remove ${name("project").name}`));
  expect(onChange).toHaveBeenLastCalledWith({ ...base, order: [{ field: "due_date", reversed: false }] });
  fireEvent.click(screen.getByLabelText(`Remove ${name("due_date").name}`));
  expect(onChange).toHaveBeenLastCalledWith({ ...base, groups: ["project"] });
});

it("no up and down chevrons: each row has a grip that's an adjustable control", () => {
  sheet({ ...base, groups: ["project", "label"] });
  const p = name("project").name;
  expect(screen.queryByLabelText(`Move ${p} up`)).toBeNull();
  const grip = screen.getByRole("slider", { name: `Reorder ${p}` });
  expect(grip.getAttribute("aria-valuetext")).toBe("1 of 2");
  expect(grip.hasAttribute("data-pan-own")).toBe(true);
});

it("the grip's arrow keys move the row", () => {
  const onChange = sheet({ ...base, groups: ["project", "label"] });
  const p = name("project").name;
  const l = name("label").name;
  fireEvent.keyDown(screen.getByRole("slider", { name: `Reorder ${p}` }), { key: "ArrowDown" });
  expect(onChange).toHaveBeenLastCalledWith({ ...base, groups: ["label", "project"] });
  onChange.mockClear();
  fireEvent.keyDown(screen.getByRole("slider", { name: `Reorder ${l}` }), { key: "ArrowDown" });
  expect(onChange).not.toHaveBeenCalled();
});

it("dragging a grip past the next row moves it there", () => {
  const onChange = sheet({
    ...base,
    order: [
      { field: "due_date", reversed: false },
      { field: "priority", reversed: false },
    ],
  });
  const rows = [...document.querySelectorAll<HTMLElement>(".sort-row")];
  rows.forEach((row, i) => {
    vi.spyOn(row, "getBoundingClientRect").mockReturnValue({
      top: i * 44,
      bottom: i * 44 + 44,
      height: 44,
      left: 0,
      right: 300,
      width: 300,
      x: 0,
      y: i * 44,
      toJSON: () => ({}),
    });
  });
  const grip = screen.getByRole("slider", { name: `Reorder ${name("due_date").name}` });
  fireEvent.pointerDown(grip, { pointerId: 1, clientY: 22, button: 0 });
  fireEvent.pointerMove(grip, { pointerId: 1, clientY: 50 });
  expect(rows[0]?.classList.contains("dragging")).toBe(true);
  fireEvent.pointerMove(grip, { pointerId: 1, clientY: 75 });
  fireEvent.pointerUp(grip, { pointerId: 1, clientY: 75 });
  expect(onChange).toHaveBeenCalledWith({
    ...base,
    order: [
      { field: "priority", reversed: false },
      { field: "due_date", reversed: false },
    ],
  });
  expect(rows[0]?.classList.contains("dragging")).toBe(false);
});

it("the default-order line says how the page lists its tasks", () => {
  render(<SortSheet arrangement={base} place={{ kind: "today" }} onChange={vi.fn()} />);
  expect(screen.getByText("Tasks are listed by date, then priority.")).toBeTruthy();
});

it("with order levels the line says how ties are listed", () => {
  render(
    <SortSheet
      arrangement={{ ...base, order: [{ field: "priority", reversed: false }] }}
      place={{ kind: "project", id: "p" }}
      onChange={vi.fn()}
    />,
  );
  expect(screen.getByText("Ties are listed in the order you set.")).toBeTruthy();
});

it("hides the add button when no choices remain", () => {
  const all = sortChoices().map((c) => c.field);
  sheet({ ...base, groups: all });
  expect(screen.queryByRole("button", { name: "Add group" })).toBeNull();
});

const panel = (onClose: () => void, run = vi.fn()) =>
  render(
    <ArrangePanel
      title="Sort"
      leading={{ label: "Reset", name: "Reset to default", run }}
      anchor={{ current: document.body }}
      onClose={onClose}
    >
      <p>body</p>
    </ArrangePanel>,
  );

it("ArrangePanel is a labelled dialog that closes on Escape", async () => {
  const onClose = vi.fn();
  panel(onClose);
  expect(screen.getByRole("dialog", { name: "Sort" })).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});

it("ArrangePanel closes on a click on the scrim and runs its action", async () => {
  const onClose = vi.fn();
  const run = vi.fn();
  const { container } = panel(onClose, run);
  fireEvent.click(screen.getByRole("button", { name: "Reset to default" }));
  expect(run).toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  const scrim = container.ownerDocument.querySelector(".sheet-scrim");
  if (!scrim) throw new Error("no scrim");
  fireEvent.click(scrim);
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});

const wide = (matches: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

it("ArrangePanel is a popover from 900px up, and a scroll does not close it", () => {
  wide(true);
  try {
    const onClose = vi.fn();
    const { container } = panel(onClose);
    expect(container.ownerDocument.querySelector(".arrange-popover")).not.toBeNull();
    expect(container.ownerDocument.querySelector(".sheet-scrim")).toBeNull();
    fireEvent.scroll(screen.getByText("body"));
    fireEvent.scroll(window);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("ArrangePanel draws outside the page's own layers, above the add button", () => {
  const { container } = panel(vi.fn());
  const dialog = screen.getByRole("dialog", { name: "Sort" });
  expect(container.contains(dialog)).toBe(false);
  expect(document.body.contains(dialog)).toBe(true);
});

it("a lone row's grip is off and out of the tab order", () => {
  sheet({ ...base, groups: ["project"] });
  const grip = screen.getByRole("slider", { name: `Reorder ${name("project").name}` });
  expect(grip.getAttribute("aria-disabled")).toBe("true");
  expect(grip.tabIndex).toBe(-1);
});
