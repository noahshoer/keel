// The # / @ list under the task card's title (issue #38). What matches is
// keel-core's (`suggest.rs`); these cover showing it, keys and taps.
import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { EditorValues, Label } from "../bindings";
import { blankValues } from "../core";
import * as fx from "../ipc/fixtures";
import { loadCoreForTests } from "../test/wasm";
import { TaskEditor } from "./TaskEditor";

beforeAll(() => {
  loadCoreForTests();
});

const labels: Label[] = ["email", "errand"].map((name) => ({
  id: name,
  name,
  color: "orange",
  item_order: 0,
  is_favorite: false,
  is_deleted: false,
}));

let onSubmit = vi.fn<(v: EditorValues) => void>();
let onCancel = vi.fn<(by: "key" | "pointer") => void>();

beforeEach(() => {
  onSubmit = vi.fn();
  onCancel = vi.fn();
});

function adding() {
  render(
    <TaskEditor
      initial={blankValues("p-inbox", null, "", [])}
      projects={fx.projects}
      sections={fx.sections}
      labels={labels}
      submitText="Add task"
      onSubmit={onSubmit}
      onCancel={onCancel}
      onChanged={() => {}}
      titleRef={createRef()}
    />,
  );
  return screen.getByPlaceholderText(/^Task name/) as HTMLTextAreaElement;
}

const type = (title: HTMLTextAreaElement, text: string) =>
  fireEvent.change(title, { target: { value: text } });
const list = () => document.querySelector(".suggest");
const rows = () => [...document.querySelectorAll(".suggest [role=option]")].map((r) => r.textContent);
const chosen = () => document.querySelector(".suggest [aria-selected=true]")?.textContent;
const key = (title: HTMLTextAreaElement, name: string) => fireEvent.keyDown(title, { key: name });

it("lists the matching labels or projects as the word is typed", () => {
  const title = adding();
  expect(list()).toBeNull();
  type(title, "Call @e");
  expect(rows()).toEqual(["email", "errand"]);
  expect(list()?.getAttribute("aria-label")).toBe("Labels");
  type(title, "Call @er");
  expect(rows()).toEqual(["errand"]);
  type(title, "Call #");
  expect(rows()).toEqual(["Inbox", "Home", "Trip"]);
  expect(list()?.getAttribute("aria-label")).toBe("Projects");
  type(title, "Call #zzz");
  expect(list()).toBeNull();
});

it("Down and Enter put the second name in the title without saving", () => {
  const title = adding();
  type(title, "Call @e");
  expect(chosen()).toBe("email");
  key(title, "ArrowDown");
  expect(chosen()).toBe("errand");
  key(title, "Enter");
  expect(title.value).toBe("Call @errand ");
  expect(title.selectionStart).toBe("Call @errand ".length);
  expect(list()).toBeNull();
  expect(onSubmit).not.toHaveBeenCalled();
});

it("Tab picks the chosen name", () => {
  const title = adding();
  type(title, "Call @e");
  key(title, "Tab");
  expect(title.value).toBe("Call @email ");
});

it("Escape closes the list, keeps the card, and stays closed for that word", () => {
  const title = adding();
  type(title, "Call @e");
  fireEvent.keyDown(title, { key: "Escape" });
  expect(list()).toBeNull();
  expect(onCancel).not.toHaveBeenCalled();
  type(title, "Call @er");
  expect(list()).toBeNull();
  type(title, "Call ");
  type(title, "Call @e");
  expect(list()).not.toBeNull();
});

it("a tap on a row picks it, without taking focus from the title", () => {
  const title = adding();
  type(title, "Call @e");
  const row = screen.getByRole("option", { name: "errand" });
  expect(fireEvent.mouseDown(row)).toBe(false);
  fireEvent.click(row);
  expect(title.value).toBe("Call @errand ");
});

it("Enter saves when what's typed already is a name", () => {
  const title = adding();
  type(title, "Call @errand");
  expect(list()).toBeNull();
  key(title, "Enter");
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

it("Enter during an IME composition is the composition's", () => {
  const title = adding();
  type(title, "Call @e");
  fireEvent.keyDown(title, { key: "Enter", isComposing: true });
  expect(title.value).toBe("Call @e");
});

it("leaving the title closes the list", () => {
  const title = adding();
  type(title, "Call @e");
  fireEvent.blur(title);
  expect(list()).toBeNull();
});
