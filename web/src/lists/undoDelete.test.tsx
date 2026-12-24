// Deleting or rescheduling a task offers it back for a few seconds.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Task } from "../bindings";
import { localToday } from "../clock";
import { applyPick, valuesFromTask } from "../core";
import { invoke } from "../ipc/invoke";
import { mockHandlers } from "../ipc/mock";
import { loadCoreForTests } from "../test/wasm";
import { UndoToast } from "./UndoToast";
import { deleteWithUndo, rescheduleWithUndo, UNDO_MS } from "./undoDelete";

const laundry = { id: "t-laundry", content: "Do laundry" };
const liveIds = async () => (await invoke("all_tasks", {})).map((t) => t.id);
const toast = () => document.querySelector(".undo-toast");

beforeAll(() => {
  loadCoreForTests();
});
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("Undo brings back the task, its sub-tasks and their reminders", async () => {
  const before = await liveIds();
  const reminders = await invoke("list_reminders", {});
  const onChanged = vi.fn();
  render(<UndoToast onChanged={onChanged} />);
  expect(screen.getByRole("status").textContent).toBe("");
  await act(() => deleteWithUndo(laundry));
  expect(await liveIds()).not.toContain("t-sheets");
  expect(toast()?.textContent).toContain("“Do laundry” deleted");
  expect(toast()?.textContent).toMatch(/With \d+ sub-tasks?/);
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(await liveIds()).toEqual(before);
  expect(await invoke("list_reminders", {})).toEqual(reminders);
  expect(toast()).toBeNull();
});

it("the message goes by itself, but waits while the pointer is on it", async () => {
  render(<UndoToast onChanged={() => {}} />);
  await act(() => deleteWithUndo(laundry));
  fireEvent.pointerEnter(toast() as Element, { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(UNDO_MS * 2));
  expect(toast()).not.toBeNull();
  fireEvent.pointerLeave(toast() as Element);
  act(() => void vi.advanceTimersByTime(UNDO_MS + 100));
  expect(toast()).toBeNull();
});

it("a second delete replaces the first, with its own time", async () => {
  render(<UndoToast onChanged={() => {}} />);
  await act(() => deleteWithUndo(laundry));
  act(() => void vi.advanceTimersByTime(UNDO_MS - 1000));
  await act(() => deleteWithUndo({ id: "t-groceries", content: "Buy groceries" }));
  act(() => void vi.advanceTimersByTime(2000));
  expect(toast()?.textContent).toContain("Buy groceries");
});

it("a failed Undo says so and can be tried again", async () => {
  render(<UndoToast onChanged={() => {}} />);
  await act(() => deleteWithUndo(laundry));
  vi.spyOn(mockHandlers, "dispatch").mockRejectedValueOnce("storage backend error");
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  await waitFor(() => expect(toast()?.textContent).toContain("Couldn’t undo"));
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  await waitFor(() => expect(toast()).toBeNull());
  expect(await liveIds()).toContain("t-laundry");
});

it("a delete that fails offers nothing", async () => {
  render(<UndoToast onChanged={() => {}} />);
  await expect(deleteWithUndo({ id: "nope", content: "Nope" })).rejects.toBe("not found: nope");
  expect(toast()).toBeNull();
});

it.each([
  ["a new date", "2099-01-05", "17:00", "5 Jan 2099, 5 PM"],
  ["no date", "", "", "No date"],
])("Undo after %s puts the old one back", async (_, date, time, note) => {
  const stored = async () => (await invoke("all_tasks", {})).find((t) => t.id === laundry.id) as Task;
  const due = async () => (await stored()).due;
  const task = await stored();
  const before = task.due;
  const values = valuesFromTask(task);
  const picked = applyPick(values, { type: "date", date, time }, false, [], [], localToday());
  render(<UndoToast onChanged={() => {}} />);
  await act(() => rescheduleWithUndo(task, values, picked));
  expect(await due()).not.toEqual(before);
  expect(toast()?.textContent).toContain("“Do laundry” rescheduled");
  expect(toast()?.textContent).toContain(note);
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  await waitFor(async () => expect(await due()).toEqual(before));
  expect(toast()).toBeNull();
});
