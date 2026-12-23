// Swiping a task's row: right completes it, left postpones it.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Task } from "../bindings";
import { localToday } from "../clock";
import { ROW_PRESS } from "../gestures/long-press";
import { BACK_MS, installRowSwipe } from "../gestures/row-swipe";
import * as fx from "../ipc/fixtures";
import { invoke } from "../ipc/invoke";
import { mockHaptics } from "../ipc/mock";
import { TaskNavProvider } from "../taskview/nav";
import { stubMedia } from "../test/media";
import { setWidth, touch } from "../test/touch";
import { loadCoreForTests } from "../test/wasm";
import { FILL_MS } from "./completion";
import { TaskRow } from "./TaskRow";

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

it("left postpones the task, showing the day it goes to", async () => {
  const { row } = show();
  const before = (await stored()).due;
  drag(row, -120, false);
  expect(under()?.className).toBe("swipe-under postpone");
  expect(under()?.textContent).toMatch(/\S/);
  act(() => {
    touch("touchend", row, 70, 100, 700);
  });
  await tick(BACK_MS);
  expect((await stored()).due).not.toEqual(before);
  expect((await stored()).checked).toBe(false);
});

it("a streak that's going asks before it's lost", async () => {
  const daily: Task = {
    ...plain,
    streak_enabled: true,
    streak_current: 5,
    due: {
      date: localToday(),
      timezone: null,
      string: "every day",
      lang: "en",
      is_recurring: true,
      recurrence: "Daily",
    },
  };
  const { row } = show(daily);
  const before = (await stored()).due;
  drag(row, -120);
  await tick(BACK_MS);
  expect(screen.getByRole("alertdialog").textContent).toContain("streak of 5");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect((await stored()).due).toEqual(before);
  drag(row, -120);
  await tick(BACK_MS);
  fireEvent.click(screen.getByRole("button", { name: "Move" }));
  await tick(0);
  expect((await stored()).due).not.toEqual(before);
});

it("under reduced motion the row goes straight back", () => {
  stubMedia({ reduced: true });
  const { row } = show();
  drag(row, 60);
  expect(row.getAttribute("style")).toBeFalsy();
  expect(under()).toBeNull();
});

it("Postpone is in the row's menu too", async () => {
  const { el } = show();
  const before = (await stored()).due;
  act(() => void el.dispatchEvent(new Event(ROW_PRESS)));
  fireEvent.click(screen.getByRole("menuitem", { name: /^Postpone, / }));
  await tick(0);
  expect((await stored()).due).not.toEqual(before);
});
