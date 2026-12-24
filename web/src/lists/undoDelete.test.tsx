// Deleting or rescheduling a task offers it back for a few seconds.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Task } from "../bindings";
import { localToday } from "../clock";
import { applyPick, valuesFromTask } from "../core";
import { invoke } from "../ipc/invoke";
import { mockHandlers } from "../ipc/mock";
import { touch } from "../test/touch";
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

/** Drags the message by (x, y) over 600 ms, and lets go. */
function dragToast(x: number, y: number) {
  const el = toast() as HTMLElement;
  const at = (px: number) => [200 + Math.sign(x) * 10 + x * px, 600 + Math.sign(y) * 10 + y * px] as const;
  act(() => void touch("touchstart", el, 200, 600, 0));
  act(() => void touch("touchmove", el, ...at(0), 50));
  act(() => void touch("touchmove", el, ...at(1), 600));
  act(() => void touch("touchend", el, ...at(1), 700));
}

it.each([
  ["left", -90, 0],
  ["right", 90, 0],
  ["down", 0, 60],
])("swiped %s, the message goes and the delete stands", async (_, x, y) => {
  render(<UndoToast onChanged={() => {}} />);
  await act(() => deleteWithUndo(laundry));
  dragToast(x, y);
  act(() => void vi.advanceTimersByTime(400));
  expect(toast()).toBeNull();
  expect(await liveIds()).not.toContain("t-laundry");
});

it("let go short or dragged up, the message stays, with its time again", async () => {
  render(<UndoToast onChanged={() => {}} />);
  await act(() => deleteWithUndo(laundry));
  act(() => void vi.advanceTimersByTime(UNDO_MS - 500));
  dragToast(20, 0);
  dragToast(0, -90);
  act(() => void vi.advanceTimersByTime(UNDO_MS - 500));
  expect(toast()).not.toBeNull();
  act(() => void vi.advanceTimersByTime(600));
  expect(toast()).toBeNull();
});

it("shows what's under the finger: the button, or the card once it's dragged", async () => {
  render(<UndoToast onChanged={() => {}} />);
  await act(() => deleteWithUndo(laundry));
  const card = toast() as HTMLElement;
  const pressed = () => card.getAttribute("data-pressed");
  act(() => void touch("touchstart", card, 100, 600, 0));
  expect(pressed()).toBe("card");
  act(() => void touch("touchend", card, 100, 600, 60));
  expect(pressed()).toBeNull();
  const undo = screen.getByRole("button", { name: "Undo" });
  act(() => void touch("touchstart", undo, 200, 600, 1000));
  expect(pressed()).toBe("undo");
  act(() => void touch("touchmove", undo, 215, 600, 1050));
  act(() => void touch("touchmove", undo, 225, 600, 1600));
  expect(pressed()).toBe("card");
  act(() => void touch("touchend", undo, 225, 600, 1700));
  expect(pressed()).toBeNull();
});
