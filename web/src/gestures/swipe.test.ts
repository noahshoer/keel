import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setWidth, touch } from "../test/touch";
import type { Swipe } from "./sheet-rules";
import { installSwipe } from "./swipe";

let uninstall: () => void;
let swipes: Swipe[];

beforeEach(() => {
  setWidth(390);
  document.body.innerHTML = `
    <main id="list">List</main>
    <input id="field" />
    <div class="tv-scrim" id="scrim"></div>
    <div class="tv-sheet" id="sheet">Sheet</div>
    <div class="modal-scrim"><div class="modal"><p id="settings">Settings</p></div></div>`;
  swipes = [];
  uninstall = installSwipe(document, (s) => swipes.push(s));
});

afterEach(() => {
  uninstall();
  document.body.innerHTML = "";
});

const el = (id: string) => document.getElementById(id) as HTMLElement;

function swipe(id: string, dx: number, dy = 0) {
  touch("touchstart", el(id), 20, 100);
  touch("touchend", el(id), 20 + dx, 100 + dy);
}

it("a rightward touch reports its travel and the width", () => {
  swipe("list", 120);
  expect(swipes).toEqual([
    { dx: 120, dy: 0, width: 390, blocked: false, inSheet: false, inSettings: false, onRow: false },
  ]);
});

it("a touch on an open task's row is the row's, except from the edges of the phone's screen", () => {
  el("list").innerHTML =
    `<div class="task"><div class="task-row" id="open"></div></div><div class="task completed"><div class="task-row" id="done"></div></div>`;
  const onRow = (id: string, x: number) => {
    touch("touchstart", el(id), x, 100);
    touch("touchend", el(id), x, 100);
    return swipes.at(-1)?.onRow;
  };
  expect(onRow("open", 200)).toBe(true);
  expect(onRow("open", 10)).toBe(false);
  expect(onRow("open", 380)).toBe(false);
  expect(onRow("done", 200)).toBe(false);
  setWidth(1024);
  expect(onRow("open", 10)).toBe(true);
});

it("a touch on the Settings screen is in Settings, and not blocked", () => {
  swipe("settings", 120);
  expect(swipes[0]?.inSettings).toBe(true);
  expect(swipes[0]?.blocked).toBe(false);
});

it("a touch on the scrim counts as in the sheet", () => {
  // So a sideways swipe on the scrim doesn't open the drawer over it.
  swipe("scrim", 120);
  expect(swipes[0]?.inSheet).toBe(true);
  swipe("sheet", 120);
  expect(swipes[1]?.inSheet).toBe(true);
});

it.each(["sheet", "sheet-scrim"])("a touch on a filter, sort or picker %s counts as in a sheet", (name) => {
  // So a sideways swipe there opens neither the drawer nor Search.
  const el2 = document.createElement("div");
  el2.id = name;
  el2.className = name;
  document.body.appendChild(el2);
  swipe(name, 120);
  el2.remove();
  expect(swipes[0]?.inSheet).toBe(true);
});

it.each(["editor-scrim", "pop-backdrop"])("a touch on the task card's %s is blocked", (name) => {
  const dim = document.createElement("div");
  dim.id = name;
  dim.className = name;
  document.body.appendChild(dim);
  swipe(name, 120);
  dim.remove();
  expect(swipes[0]?.blocked).toBe(true);
});

it("a touch starting in a field is blocked", () => {
  swipe("field", 120);
  expect(swipes[0]?.blocked).toBe(true);
});

it("reports nothing after uninstall", () => {
  const spy = vi.fn();
  uninstall();
  uninstall = installSwipe(document, spy);
  uninstall();
  swipe("list", 120);
  expect(spy).not.toHaveBeenCalled();
  expect(swipes).toEqual([]);
  uninstall = () => {};
});
