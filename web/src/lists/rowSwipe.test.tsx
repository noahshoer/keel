// Swiping a task's row: right completes it, left opens the scheduler.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Task } from "../bindings";
import { localToday } from "../clock";
import * as core from "../core";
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
vi.mock("../core", async (original) => {
  const actual = await original<typeof import("../core")>();
  return { ...actual, dueLabel: vi.fn(actual.dueLabel) };
});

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
  const onChanged = vi.fn();
  const draw = (t: Task) => (
    <TaskNavProvider all={fx.tasks}>
      <TaskRow
        row={{ task: t, progress: null }}
        today={localToday()}
        location={null}
        labels={[]}
        reminders={[]}
        onChanged={onChanged}
      />
    </TaskNavProvider>
  );
  const { container, rerender } = render(draw(task));
  const el = container.querySelector(".task") as HTMLElement;
  return {
    el,
    row: container.querySelector(".task-row") as HTMLElement,
    onChanged,
    update: (t: Task) => rerender(draw(t)),
  };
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

it.each([1, -1])("pulled on past its action, the row slows and stops short of the limit (%i)", (dir) => {
  const { row } = show();
  const at = () => Math.abs(Number.parseFloat(row.style.transform.slice("translateX(".length)));
  drag(row, 144 * dir, false);
  expect(at()).toBe(120);
  act(() => {
    touch("touchmove", row, 200 + 380 * dir, 100, 800);
  });
  expect(at()).toBeGreaterThan(120);
  expect(at()).toBeLessThan(144);
});

it.each([1, -1])("its pill grows beside it, a gap away, and goes with it (%i)", (dir) => {
  const { row } = show();
  drag(row, 60 * dir, false);
  const fill = document.querySelector(".swipe-fill") as HTMLElement;
  const mark = document.querySelector(".swipe-mark") as HTMLElement;
  expect(fill.style.transform).toBe(`translateX(${52 * dir}px)`);
  expect(mark.style.transform).toBe(`translateX(${26 * dir}px)`);
  // The finger has them: nothing eases.
  expect([row, fill, mark].map((el) => el.style.transition)).toEqual(["", "", ""]);
  act(() => {
    touch("touchend", row, 200 + 70 * dir, 100, 700);
  });
  expect(fill.style.transform).toBe("translateX(0px)");
  expect(mark.style.opacity).toBe("0");
});

it("a completed row clears the edge of the screen, not just its card", () => {
  const { row } = show();
  vi.spyOn(row, "getBoundingClientRect").mockReturnValue({ left: 26 } as DOMRect);
  drag(row, 120);
  expect(row.style.transform).toBe("translateX(364px)");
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

it("right slides the card off and completes the task, then tells the list", async () => {
  const { el, row, onChanged } = show();
  drag(row, 120);
  expect(row.style.transform).toBe("translateX(390px)");
  // No fill and switch-off: the card has already gone.
  expect(el.className).toBe("task");
  await tick(0);
  expect((await stored()).checked).toBe(true);
  expect(onChanged).not.toHaveBeenCalled();
  await tick(300);
  expect(onChanged).toHaveBeenCalledTimes(1);
  expect(row.style.transform).toBe("translateX(390px)");
});

it("a repeating task that stays slides back in with its next date", async () => {
  const daily = (date: string): Task => ({
    ...plain,
    due: { date, timezone: null, string: "every day", lang: "en", is_recurring: true, recurrence: "Daily" },
  });
  const { row, update } = show(daily("2026-12-24"));
  drag(row, 120);
  await tick(300);
  update(daily("2026-12-25"));
  expect(row.style.transform).toBe("translateX(0px)");
  await tick(BACK_MS);
  expect(under()).toBeNull();
});

it("a completion that can't be saved slides the card back in", async () => {
  vi.spyOn(mockHandlers, "dispatch").mockRejectedValueOnce("storage backend error");
  const { row, onChanged } = show();
  drag(row, 120);
  await tick(300);
  expect(row.style.transform).toBe("translateX(0px)");
  expect(onChanged).toHaveBeenCalledTimes(1);
});

it("under reduced motion right completes as the circle does", async () => {
  stubMedia({ reduced: true });
  const { el, row } = show();
  drag(row, 120);
  expect(row.getAttribute("style")).toBeFalsy();
  expect(el.className).toBe("task completing");
});

it("a swipe doesn't draw the row again", () => {
  const { row } = show();
  const drawn = vi.mocked(core.dueLabel);
  drawn.mockClear();
  drag(row, -60, false);
  expect(under()).not.toBeNull();
  expect(drawn).not.toHaveBeenCalled();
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

it("the stylesheet leaves a dragged row's movement to the finger", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
  // `.task-row` eases its transform otherwise, which restarted on every move.
  expect(css).toMatch(/\.task\[data-swiping\] > \.task-row \{[^}]*transition: none;/);
});
