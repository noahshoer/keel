import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Filter } from "../bindings";
import { loadCoreForTests } from "../test/wasm";
import { FilterSheet } from "./FilterSheet";

const { addFilter } = vi.hoisted(() => ({ addFilter: vi.fn(() => Promise.resolve()) }));
vi.mock("../ipc/actions", () => ({ addFilter }));

beforeAll(() => {
  loadCoreForTests();
});
beforeEach(() => {
  addFilter.mockClear();
});

const saved = (id: string, name: string, query: string): Filter => ({
  id,
  name,
  query,
  color: "",
  item_order: 0,
  is_favorite: false,
  is_deleted: false,
});

const setup = (over: Partial<Parameters<typeof FilterSheet>[0]> = {}) => {
  const props = {
    initial: "",
    names: { projects: [], sections: [], labels: [] },
    filters: [] as Filter[],
    counts: { shown: 3, total: 5 },
    anchor: { current: document.body },
    onDraft: vi.fn(),
    onSave: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(<FilterSheet {...props} />);
  return props;
};
const field = () => screen.getByLabelText("Query") as HTMLTextAreaElement;
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const enter = () => fireEvent.keyDown(field(), { key: "Enter" });

it("is titled Filter, and counts matches", () => {
  setup();
  expect(screen.getByRole("dialog", { name: "Filter" })).toBeTruthy();
  expect(screen.getByText("3 of 5 tasks match")).toBeTruthy();
});

it("a query that doesn't read swaps the count for a message", () => {
  setup();
  type("p1 &");
  expect(screen.queryByText("3 of 5 tasks match")).toBeNull();
  expect(screen.getByText("Not applied. The page still shows 3 of 5 tasks.")).toBeTruthy();
});

it("the field isn't monospaced", () => {
  setup();
  expect(document.querySelector(".filter-field")?.classList.contains("mono")).toBe(false);
});

const chip = (text: string) => {
  const c = [...document.querySelectorAll<HTMLElement>(".filter-example")].find(
    (e) => e.textContent === text,
  );
  if (!c) throw new Error(`no ${text} chip`);
  return c;
};

it("shows example chips painted as the field paints their terms", () => {
  setup();
  expect(chip("p1").querySelector(".hl-p1")).not.toBeNull();
  expect(chip("today").querySelector("[class*='hl-due-']")).not.toBeNull();
});

it("a chip goes in at the caret and the field keeps the focus", () => {
  setup({ initial: "today & overdue" });
  const f = field();
  f.focus();
  f.setSelectionRange(2, 2);
  // A press doesn't take the focus from the field (so the keyboard stays up).
  const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  chip("p1").dispatchEvent(down);
  expect(down.defaultPrevented).toBe(true);
  fireEvent.click(chip("p1"));
  expect(field().value).toBe("today & p1 & overdue");
  expect(document.activeElement).toBe(field());
  expect(field().selectionStart).toBe(10);
});

it("a chip with the field not focused goes at the end", () => {
  setup({ initial: "today" });
  fireEvent.click(chip("p1"));
  expect(field().value).toBe("today & p1");
});

it("a saved filter that doesn't read is flagged with why", () => {
  setup({ filters: [saved("f1", "Errands", "#Errands & today"), saved("f2", "Urgent", "p1")] });
  const row = screen.getByRole("button", { name: /Errands/ });
  expect(row.querySelector(".filter-row-warn")).not.toBeNull();
  expect(row.textContent).toContain("No project named “Errands”.");
  expect(screen.getByRole("button", { name: /Urgent/ }).querySelector(".filter-row-warn")).toBeNull();
});

it("Return closes with the sheet's slide, not at once", async () => {
  // A blank query closes at once (no backend check first).
  const { onClose } = setup({ initial: "p1" });
  type("");
  enter();
  expect(onClose).not.toHaveBeenCalled();
  expect((document.querySelector(".sheet") as HTMLElement).style.transform).toBe("translateY(100%)");
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});

it("a valid draft is previewed", () => {
  const { onDraft } = setup();
  type("p1");
  expect(onDraft).toHaveBeenLastCalledWith("p1");
});

it("an invalid draft shows its problem and previews nothing", () => {
  const { onDraft } = setup();
  type("p1 &");
  expect(document.querySelector(".filter-problem")).not.toBeNull();
  expect(onDraft).toHaveBeenLastCalledWith(null);
});

it("a blank draft previews as no filter", () => {
  const { onDraft } = setup({ initial: "p1" });
  type("");
  expect(onDraft).toHaveBeenLastCalledWith("");
});

it("Enter with a valid changed draft saves once, then closes", async () => {
  const { onSave, onClose } = setup();
  type("p1");
  enter();
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenCalledWith("p1");
});

it("Enter with an unchanged draft just closes", async () => {
  const { onSave, onClose } = setup({ initial: "p1" });
  enter();
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(onSave).not.toHaveBeenCalled();
});

it("closing with an invalid draft does not save", async () => {
  const { onSave, onClose } = setup();
  type("p1 &");
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(onSave).not.toHaveBeenCalled();
});

it("closing with a valid changed draft saves it", async () => {
  const { onSave, onClose } = setup();
  type("p2");
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(onSave).toHaveBeenCalledWith("p2");
});

it("Done keeps a draft that reads, once, and closes", async () => {
  const { onSave, onClose } = setup();
  type("p2");
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenCalledWith("p2");
});

it("tapping a saved filter puts its query in the field and previews it", () => {
  const { onDraft } = setup({ filters: [saved("f1", "Urgent", "p1 & today")] });
  fireEvent.click(screen.getByRole("button", { name: /Urgent/ }));
  expect(field().value).toBe("p1 & today");
  expect(onDraft).toHaveBeenLastCalledWith("p1 & today");
  expect(screen.getByText("Your filters")).toBeTruthy();
});

it("each saved filter shows its query after its name", () => {
  setup({ filters: [saved("f1", "Urgent", "p1 & today")] });
  const row = screen.getByRole("button", { name: /Urgent/ });
  expect(row.textContent).toBe("Urgentp1 & today");
  expect(row.querySelector(".filter-row-query")?.classList.contains("mono")).toBe(false);
  expect(row.querySelector(".filter-row-query")?.textContent).toBe("p1 & today");
});

it("Save as a filter is hidden for a blank, invalid or already saved draft", () => {
  setup({ filters: [saved("f1", "Urgent", "p1")] });
  expect(screen.queryByRole("button", { name: "Save as a filter" })).toBeNull();
  type("p1 &");
  expect(screen.queryByRole("button", { name: "Save as a filter" })).toBeNull();
  type("p1");
  expect(screen.queryByRole("button", { name: "Save as a filter" })).toBeNull();
  type("p2");
  expect(screen.getByRole("button", { name: "Save as a filter" })).toBeTruthy();
});

it("Save as a filter asks for a name and creates the filter", async () => {
  const onFilterAdded = vi.fn();
  setup({ onFilterAdded });
  type("p2");
  fireEvent.click(screen.getByRole("button", { name: "Save as a filter" }));
  const name = screen.getByPlaceholderText("Filter name") as HTMLInputElement;
  fireEvent.change(name, { target: { value: "Second" } });
  await act(async () => {
    fireEvent.keyDown(name, { key: "Enter" });
  });
  expect(addFilter).toHaveBeenCalledWith("Second", "p2");
  await waitFor(() => expect(onFilterAdded).toHaveBeenCalled());
});

it("Clear saves an empty filter and closes, keeping nothing typed", async () => {
  const { onSave, onClose } = setup({ initial: "p1" });
  type("p2");
  fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenCalledWith("");
});

it("a filter that can't be created says why and keeps the name", async () => {
  addFilter.mockImplementationOnce(() => Promise.reject("Name taken."));
  const onFilterAdded = vi.fn();
  setup({ onFilterAdded });
  type("p2");
  fireEvent.click(screen.getByRole("button", { name: "Save as a filter" }));
  const name = screen.getByPlaceholderText("Filter name") as HTMLInputElement;
  fireEvent.change(name, { target: { value: "Second" } });
  await act(async () => {
    fireEvent.keyDown(name, { key: "Enter" });
  });
  await waitFor(() => expect(screen.getByText("Couldn’t save the filter: Name taken.")).toBeTruthy());
  expect((screen.getByPlaceholderText("Filter name") as HTMLInputElement).value).toBe("Second");
  expect(onFilterAdded).not.toHaveBeenCalled();
});
