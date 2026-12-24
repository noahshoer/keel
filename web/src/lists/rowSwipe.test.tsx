// Swiping a task's row: right completes it, left opens the scheduler.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Task } from "../bindings";
import { localToday } from "../clock";
import { quickDates } from "../core";
import { ROW_PRESS } from "../gestures/long-press";
import { BACK_MS, installRowSwipe } from "../gestures/row-swipe";
import * as fx from "../ipc/fixtures";
import { invoke } from "../ipc/invoke";
import { mockHandlers, mockHaptics } from "../ipc/mock";
import { TaskNavProvider } from "../taskview/nav";
import { stubMedia } from "../test/media";
import { setWidth, touch } from "../test/touch";
import { loadCoreForTests } from "../test/wasm";
import { FILL_MS } from "./completion";
import { TaskRow } from "./TaskRow";
import { UndoToast } from "./UndoToast";
import { deleteWithUndo, UNDO_MS } from "./undoDelete";

let uninstall: () => void;
beforeAll(() => {
  loadCoreForTests();
});
beforeEach(() => {
  vi.useFakeTimers();
  setWidth(390);
  uninstall = installRowSwipe(document);
});
afterEach(() => {
  uninstall();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const plain = { ...(fx.tasks.find((t) => t.id === "t-laundry") as Task) };
const stored = async () => (await invoke("all_tasks", {})).find((t) => t.id === "t-laundry") as Task;
const tick = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

function show(task: Task = plain) {
  const { container } = render(
    <TaskNavProvider all={fx.tasks}>
      <TaskRow
        row={{ task, progress: null }}
        today={localToday()}
        location={null}
        labels={[]}
        reminders={[]}
        onChanged={() => {}}
      />
    </TaskNavProvider>,
  );
  const task_ = container.querySelector(".task") as HTMLElement;
  return { el: task_, row: container.querySelector(".task-row") as HTMLElement };
}
const under = () => document.querySelector(".swipe-under");

/** Drags `row` `px` across (past the slop, where the row starts to move), and lets go if `end`. */
function drag(row: HTMLElement, px: number, end = true) {
  const from = 200;
  const slop = Math.sign(px) * 10;
  act(() => {
    touch("touchstart", row, from, 100, 0);
    touch("touchmove", row, from + slop, 100, 50);
    touch("touchmove", row, from + slop + px, 100, 600);
    if (end) touch("touchend", row, from + slop + px, 100, 700);
  });
}

it("the row follows the finger over its action, which turns solid far enough across", async () => {
  const { el, row } = show();
  drag(row, 60, false);
  expect(row.style.transform).toBe("translateX(60px)");
  expect(under()?.className).toBe("swipe-under complete");
  expect(el.dataset["armed"]).toBeUndefined();
  act(() => {
    touch("touchmove", row, 320, 100, 800);
  });
  expect(el.dataset["armed"]).toBe("");
  await tick(0);
  expect(mockHaptics()).toEqual(["complete"]);
});

it("let go short, it springs back and nothing changes", async () => {
  const { el, row } = show();
  drag(row, 60);
  expect(row.style.transform).toBe("translateX(0px)");
  await tick(BACK_MS + FILL_MS);
  expect(under()).toBeNull();
  expect(row.getAttribute("style")).toBeFalsy();
  expect(el.className).toBe("task");
  expect((await stored()).checked).toBe(false);
});

it("right completes the task, as its circle does", async () => {
  const { el, row } = show();
  drag(row, 120);
  expect(el.className).toBe("task completing");
  await tick(FILL_MS);
  expect(el.className).toBe("task completing switch-off");
  expect((await stored()).checked).toBe(true);
});

const daily: Task = {
  ...plain,
  due: {
    date: localToday(),
    timezone: null,
    string: "every day",
    lang: "en",
    is_recurring: true,
    recurrence: "Daily",
  },
};
const quick = () => [...document.querySelectorAll(".sched-quick .menu-label")].map((e) => e.textContent);
const choose = (name: string) => fireEvent.click(screen.getByText(name));
/** Past the sheet's slide away. */
const closed = () => tick(1000);

it("left opens the scheduler, and a quick choice there moves the task", async () => {
  const { row } = show();
  const before = (await stored()).due;
  drag(row, -120, false);
  expect(under()?.className).toBe("swipe-under postpone");
  expect(under()?.textContent).toBe("Schedule");
  act(() => {
    touch("touchend", row, 70, 100, 700);
  });
  expect(document.querySelector(".sheet .scheduler")).not.toBeNull();
  expect((await stored()).due).toEqual(before);
  // It doesn't repeat.
  expect(quick()).not.toContain("Next occurrence");
  choose("Next week");
  await closed();
  expect(document.querySelector(".scheduler")).toBeNull();
  expect((await stored()).due?.date).toBe(quickDates(localToday())[3]?.[2]);
});

it("closed without a pick, the scheduler changes nothing", async () => {
  const { row } = show();
  const dispatch = vi.spyOn(mockHandlers, "dispatch");
  drag(row, -120);
  choose("Done");
  await closed();
  expect(document.querySelector(".scheduler")).toBeNull();
  expect(dispatch).not.toHaveBeenCalled();
});

it("what's picked on the calendar is saved once, as the scheduler closes", async () => {
  const { row } = show({ ...plain, due: null });
  const dispatch = vi.spyOn(mockHandlers, "dispatch");
  drag(row, -120);
  choose("Pick a date and time");
  const day = document.querySelector(`button[data-date="${localToday()}"]`) as Element;
  fireEvent.click(day);
  expect(dispatch).not.toHaveBeenCalled();
  choose("Done");
  await closed();
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect((await stored()).due?.date).toBe(localToday());
});

it("a repeating task can skip to its next occurrence", async () => {
  const { row } = show(daily);
  drag(row, -120);
  expect(quick()).toContain("Next occurrence");
  // A repeat always has a date.
  expect(quick()).not.toContain("No date");
  choose("Next occurrence");
  await closed();
  const due = (await stored()).due;
  expect(due?.date).toBe(quickDates(localToday())[1]?.[2]);
  expect(due?.recurrence).toBe("Daily");
});

it("a streak that's going asks before it's lost", async () => {
  const { row } = show({ ...daily, streak_enabled: true, streak_current: 5 });
  const before = (await stored()).due;
  drag(row, -120);
  choose("Next occurrence");
  await closed();
  expect(screen.getByRole("alertdialog").textContent).toContain("streak of 5");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await tick(0);
  expect((await stored()).due).toEqual(before);
  drag(row, -120);
  choose("Next occurrence");
  await closed();
  fireEvent.click(screen.getByRole("button", { name: "Move" }));
  await tick(0);
  expect((await stored()).due).not.toEqual(before);
});

it("on a wide window it hangs from the row; Escape closes it", async () => {
  stubMedia({ wide: true });
  const { row } = show();
  drag(row, -120);
  const pop = screen.getByRole("dialog", { name: "Date" });
  expect(pop.classList.contains("popover")).toBe(true);
  expect(pop.contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  await tick(0);
  expect(document.querySelector(".scheduler")).toBeNull();
});

const toast = () => document.querySelector(".undo-toast")?.textContent;
/** A task deleted, its Undo still showing, then another swiped left. */
async function undoThenSchedule() {
  render(<UndoToast onChanged={() => {}} />);
  await act(() => deleteWithUndo({ id: "t-taxes", content: "File the taxes" }));
  expect(toast()).toContain("File the taxes");
  drag(show().row, -120);
  expect(document.querySelector(".scheduler")).not.toBeNull();
}

it.each([false, true])(
  "an earlier Undo waits out of sight while the scheduler is open (wide: %s)",
  async (wide) => {
    stubMedia({ wide });
    await undoThenSchedule();
    expect(toast()).toBeUndefined();
    await tick(UNDO_MS * 2);
    if (wide) fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    else choose("Done");
    await closed();
    expect(toast()).toContain("“File the taxes” deleted");
    await tick(UNDO_MS);
    expect(toast()).toBeUndefined();
  },
);

it("a date picked there replaces the earlier Undo", async () => {
  await undoThenSchedule();
  choose("Tomorrow");
  await closed();
  expect(toast()).toContain("“Do laundry” rescheduled");
});

it("under reduced motion the row goes straight back", () => {
  stubMedia({ reduced: true });
  const { row } = show();
  drag(row, 60);
  expect(row.getAttribute("style")).toBeFalsy();
  expect(under()).toBeNull();
});

it("Schedule… is in the row's menu too", () => {
  const { el } = show();
  act(() => void el.dispatchEvent(new Event(ROW_PRESS)));
  fireEvent.click(screen.getByRole("menuitem", { name: "Schedule…" }));
  expect(document.querySelector(".scheduler")).not.toBeNull();
});
