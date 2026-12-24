// Swiping a task's row: right completes it, left postpones it.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Task } from "../bindings";
import { localToday } from "../clock";
import * as core from "../core";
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

it("left postpones the task and springs back", async () => {
  const { row } = show();
  const before = (await stored()).due;
  drag(row, -120, false);
  expect(under()?.className).toBe("swipe-under postpone");
  expect(under()?.textContent).toBe("Postpone");
  act(() => {
    touch("touchend", row, 70, 100, 700);
  });
  expect(row.style.transform).toBe("translateX(0px)");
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

it("the stylesheet leaves a dragged row's movement to the finger", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
  // `.task-row` eases its transform otherwise, which restarted on every move.
  expect(css).toMatch(/\.task\[data-swiping\] > \.task-row \{[^}]*transition: none;/);
});
