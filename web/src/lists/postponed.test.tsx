// A task whose new date takes it off a list goes the way a completed one does, upright.
import { render } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Card, Task } from "../bindings";
import { localToday } from "../clock";
import { applyPick, valuesFromTask } from "../core";
import { saveEdit } from "../editor/save";
import * as fx from "../ipc/fixtures";
import { TaskNavProvider } from "../taskview/nav";
import { stubMedia } from "../test/media";
import { loadCoreForTests } from "../test/wasm";
import { CardList } from "./CardList";
import { OFF_MS } from "./completion";
import { forgetPostponed, POSTPONED_MS } from "./postponed";
import { LEAVE_MS } from "./presence";
import { rescheduleWithUndo, undoLast } from "./undoDelete";

const task = (id: string) => fx.tasks.find((t) => t.id === id) as Task;
const [laundry, groceries] = [task("t-laundry"), task("t-groceries")];
const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({ cancel: () => {} }));

beforeAll(() => {
  loadCoreForTests();
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  animate.mockClear();
  Element.prototype.animate = animate as unknown as Element["animate"];
});
afterEach(() => {
  forgetPostponed();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
});

const card = (head: Task, rows: Task[] = [], head_matches = true): Card => ({
  head: { task: head, progress: null },
  head_matches,
  rows: rows.map((t) => ({ task: t, progress: null })),
});

function show(cards: Card[]) {
  const draw = (c: Card[]) => (
    <TaskNavProvider all={fx.tasks}>
      <CardList
        cards={c}
        today={localToday()}
        locations={new Map()}
        page={{ names: false, sectionHeads: true }}
        labels={[]}
        reminders={[]}
        onChanged={() => {}}
      />
    </TaskNavProvider>
  );
  const { container, rerender } = render(draw(cards));
  return {
    zapped: () => [...container.querySelectorAll<HTMLElement>("[data-zap]")],
    cards: () => container.querySelectorAll(".task-card").length,
    update: (c: Card[]) => rerender(draw(c)),
  };
}

const later = (t: Task) => {
  const before = valuesFromTask(t);
  const pick = { type: "date", date: "2099-01-05", time: "" } as const;
  return [before, applyPick(before, pick, false, [], [], localToday())] as const;
};
const postpone = (t: Task) => rescheduleWithUndo(t, ...later(t));

it("its card zaps away instead of only closing", async () => {
  const list = show([card(laundry), card(groceries)]);
  await postpone(laundry);
  list.update([card(groceries)]);
  expect(list.zapped().map((e) => e.className)).toEqual(["task-card"]);
  expect(list.zapped()[0]?.style.getPropertyValue("--collapse-from")).toBe("0px");
  // app.css has it.
  expect(animate).not.toHaveBeenCalled();
});

it("a date saved in the task view does the same", async () => {
  const list = show([card(laundry), card(groceries)]);
  await saveEdit(laundry.id, ...later(laundry), null, localToday());
  list.update([card(groceries)]);
  expect(list.zapped()).toHaveLength(1);
});

it("a sub-task goes alone from a card that stays, and with the card when it was all it showed", async () => {
  const both = show([card(laundry, [groceries])]);
  const only = show([card(laundry, [groceries], false), card(task("t-taxes"))]);
  await postpone(groceries);
  both.update([card(laundry)]);
  expect(both.zapped().map((e) => e.dataset["menuId"])).toEqual([groceries.id]);
  only.update([card(task("t-taxes"))]);
  expect(only.zapped().map((e) => e.className)).toEqual(["task-card"]);
});

it("one that stays on the page stays put", async () => {
  const list = show([card(laundry)]);
  await postpone(laundry);
  list.update([card({ ...laundry, content: "Do the laundry" })]);
  expect(list.zapped()).toEqual([]);
  expect(list.cards()).toBe(1);
});

it("what arrives with it waits for its gap to start closing", async () => {
  const list = show([card(laundry)]);
  await postpone(laundry);
  list.update([card(groceries)]);
  expect(animate).toHaveBeenCalledTimes(1);
  expect(animate.mock.calls[0]?.[1]).toMatchObject({ delay: OFF_MS - LEAVE_MS, fill: "backwards" });
});

it("anything else that leaves only closes, and so does the task once a moment has passed", async () => {
  const list = show([card(laundry), card(groceries), card(task("t-taxes"))]);
  await postpone(laundry);
  list.update([card(laundry), card(groceries)]);
  expect(list.zapped()).toEqual([]);
  vi.setSystemTime(Date.now() + POSTPONED_MS + 1);
  list.update([card(groceries)]);
  expect(list.zapped()).toEqual([]);
  expect(animate).toHaveBeenCalledTimes(2);
});

it("Undo doesn't zap it from where it went", async () => {
  const list = show([card(laundry), card(groceries)]);
  await postpone(laundry);
  await undoLast();
  list.update([card(groceries)]);
  expect(list.zapped()).toEqual([]);
});

it("under reduced motion it only fades", async () => {
  stubMedia({ reduced: true });
  const list = show([card(laundry), card(groceries)]);
  await postpone(laundry);
  list.update([card(groceries)]);
  expect(list.zapped()).toEqual([]);
  expect(animate.mock.calls[0]?.[0]).toEqual([{ opacity: 1 }, { opacity: 0 }]);
});
