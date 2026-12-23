import { act, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { Task } from "../bindings";
import { makeTask } from "../ipc/fixtures";
import { invoke } from "../ipc/invoke";
import { FILL_MS, OFF_MS } from "../lists/completion";
import { loadCoreForTests } from "../test/wasm";
import { TaskNavProvider } from "./nav";
import { type TaskNav, TaskNavContext } from "./nav-context";
import { SubtaskRow } from "./SubtaskRow";

vi.mock("../ipc/invoke", async (real) => ({
  ...(await real<typeof import("../ipc/invoke")>()),
  invoke: vi.fn(() => Promise.resolve({ id_mapping: {} })),
}));

beforeAll(() => {
  loadCoreForTests();
});

afterEach(() => {
  vi.mocked(invoke).mockClear();
  vi.useRealTimers();
});

const task = (over: Partial<Task> = {}) =>
  makeTask({ id: "s", project_id: "p", content: "Push ups", ...over });
const show = (t: Task, done: boolean) =>
  render(
    <TaskNavProvider all={[t]}>
      <SubtaskRow row={{ task: t, progress: null, done }} onOpen={() => {}} onChanged={() => {}} />
    </TaskNavProvider>,
  ).container;

const sent = () =>
  (vi.mocked(invoke).mock.lastCall as unknown as [string, { cmd: { action: unknown } }])[1].cmd.action;

it("a repeating sub-task done this round shows done, and its circle undoes it", () => {
  const c = show(task(), true);
  expect(c.querySelector(".tv-sub.done")).not.toBeNull();
  const circle = within(c).getByRole("button", { name: "Reopen Push ups" });
  expect(circle.className).toContain("done");
  fireEvent.click(circle);
  expect(sent()).toEqual({ type: "task_uncomplete", id: "s" });
});

it("a checked sub-task's circle reopens it", () => {
  const c = show(task({ checked: true }), true);
  const circle = within(c).getByRole("button", { name: "Reopen Push ups" });
  expect(circle.className).toContain("done");
  fireEvent.click(circle);
  // Reopening plays no vibration.
  expect(invoke).toHaveBeenCalledOnce();
});

const sentActions = () =>
  vi
    .mocked(invoke)
    .mock.calls.filter(([cmd]) => cmd !== "haptic")
    .map((call) => (call as unknown as [string, { cmd: { action: unknown } }])[1].cmd.action);
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

it("an open sub-task's circle fills, switches off, then completes it", async () => {
  vi.useFakeTimers();
  const c = show(task(), false);
  const circle = within(c).getByRole("button", { name: "Complete Push ups" });
  expect(circle.title).toBe("Complete Push ups");
  // Its circle carries the same Keel mark as a list row's.
  expect(circle.querySelector("svg.done-mark")).not.toBeNull();
  fireEvent.click(circle);
  expect(invoke).toHaveBeenCalledWith("haptic", { kind: "complete" });
  const row = c.querySelector(".tv-sub") as HTMLElement;
  expect(row.className).toBe("tv-sub completing");
  expect(sentActions()).toEqual([]);
  await wait(FILL_MS);
  expect(row.className).toBe("tv-sub completing switch-off");
  expect(row.style.getPropertyValue("--collapse-from")).not.toBe("");
  expect(sentActions()).toEqual([]);
  await wait(OFF_MS);
  expect(sentActions()).toEqual([{ type: "task_complete", id: "s" }]);
  // It stays switched off until the reload drops it.
  expect(row.className).toBe("tv-sub completing switch-off");
});

it("a second tap while the circle fills takes the completion back", async () => {
  vi.useFakeTimers();
  const c = show(task(), false);
  const circle = within(c).getByRole("button", { name: "Complete Push ups" });
  fireEvent.click(circle);
  await wait(FILL_MS / 2);
  fireEvent.click(circle);
  expect((c.querySelector(".tv-sub") as HTMLElement).className).toBe("tv-sub");
  await wait(FILL_MS + OFF_MS);
  expect(sentActions()).toEqual([]);
});

it("leaving the view mid-animation completes nothing", async () => {
  vi.useFakeTimers();
  const t = task();
  const view = render(
    <TaskNavProvider all={[t]}>
      <SubtaskRow row={{ task: t, progress: null, done: false }} onOpen={() => {}} onChanged={() => {}} />
    </TaskNavProvider>,
  );
  fireEvent.click(view.getByRole("button", { name: "Complete Push ups" }));
  await wait(FILL_MS);
  view.unmount();
  await wait(OFF_MS);
  expect(sentActions()).toEqual([]);
});

it("a sub-task with a streak shows its count after its name", () => {
  const c = show(task({ streak_enabled: true, streak_current: 6 }), false);
  const badge = c.querySelector(".tv-sub .streak");
  expect(badge?.textContent).toBe("6");
  expect(badge?.previousElementSibling?.classList.contains("task-content")).toBe(true);
});

it("a sub-task without a streak shows no count", () => {
  expect(show(task(), false).querySelector(".streak")).toBeNull();
});

const stubNav = (completedHere: () => void): TaskNav => ({
  stack: ["p"],
  showCompleted: false,
  addSub: false,
  closeAsked: false,
  backAsked: false,
  openedFrom: null,
  open: () => {},
  openAdding: () => {},
  push: () => {},
  back: () => {},
  close: () => {},
  askClose: () => {},
  askBack: () => {},
  setShowCompleted: () => {},
  clearAddSub: () => {},
  clearCloseAsked: () => {},
  clearBackAsked: () => {},
  completedHere,
  holdCircles: () => true,
  releaseCircles: () => Promise.resolve(),
  prune: () => {},
});

async function completeWith(autoCompleted: string[]) {
  vi.useFakeTimers();
  vi.mocked(invoke).mockImplementation(() =>
    Promise.resolve({
      id_mapping: {},
      auto_completed: autoCompleted,
      deleted: { task_ids: [], reminder_ids: [] },
      postponed: null,
    }),
  );
  const completedHere = vi.fn();
  const onChanged = vi.fn();
  const t = task({ parent_id: "p" });
  const c = render(
    <TaskNavContext value={stubNav(completedHere)}>
      <SubtaskRow row={{ task: t, progress: null, done: false }} onOpen={() => {}} onChanged={onChanged} />
    </TaskNavContext>,
  ).container;
  fireEvent.click(c.querySelector("button.check") as HTMLButtonElement);
  await wait(FILL_MS + OFF_MS);
  expect(onChanged).toHaveBeenCalled();
  return completedHere;
}

it("completing the last sub-task closes the parent's view when the parent completed with it", async () => {
  expect(await completeWith(["p"])).toHaveBeenCalledOnce();
});

it("completing a sub-task leaves the view open when the parent didn't complete", async () => {
  expect(await completeWith([])).not.toHaveBeenCalled();
});

it("with completed sub-tasks shown, the circle fills and the row stays, done", async () => {
  vi.useFakeTimers();
  const onChanged = vi.fn();
  const t = task({ parent_id: "p" });
  const view = render(
    <TaskNavContext value={{ ...stubNav(() => {}), showCompleted: true }}>
      <SubtaskRow row={{ task: t, progress: null, done: false }} onOpen={() => {}} onChanged={onChanged} />
    </TaskNavContext>,
  );
  fireEvent.click(view.getByRole("button", { name: "Complete Push ups" }));
  await wait(FILL_MS);
  expect(sentActions()).toEqual([{ type: "task_complete", id: "s" }]);
  const row = view.container.querySelector(".tv-sub") as HTMLElement;
  expect(row.className).not.toContain("switch-off");
  // The reload brings it back done: the plain done row, no fill left over.
  view.rerender(
    <TaskNavContext value={{ ...stubNav(() => {}), showCompleted: true }}>
      <SubtaskRow
        row={{ task: { ...t, checked: true }, progress: null, done: true }}
        onOpen={() => {}}
        onChanged={onChanged}
      />
    </TaskNavContext>,
  );
  expect(row.className).toBe("tv-sub done");
});
