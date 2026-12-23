import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubMedia } from "../test/media";
import { setWidth, touch } from "../test/touch";
import { installSearchDrag } from "./searchDrag";

let uninstall: () => void;
let calls: string[];
let hasBack: boolean;
let canPush: boolean;

const ghostEl = () => document.querySelector<HTMLElement>(".view-ghost");
const content = () => document.querySelector(".content") as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  setWidth(390);
  document.body.innerHTML = `<div class="app"><main class="main"><div class="content"><p>Results</p></div></main></div>`;
  Object.defineProperty(document.querySelector(".main"), "offsetWidth", { value: 390 });
  calls = [];
  hasBack = true;
  canPush = false;
  uninstall = installSearchDrag(document, {
    hasBack: () => hasBack,
    canPush: () => canPush,
    leave: () => calls.push("leave"),
    cancel: () => calls.push("cancel"),
    push: () => calls.push("push"),
    pushed: () => calls.push("pushed"),
    pushCancel: () => calls.push("pushCancel"),
  });
});

afterEach(() => {
  uninstall();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

const drag = (to: number, end: boolean, at = 0) => {
  touch("touchstart", content(), 20, 300, at);
  touch("touchmove", content(), 40, 302, at + 10);
  touch("touchmove", content(), to, 304, at + 500);
  if (end) touch("touchend", content(), to, 304, at + 510);
};

it("dragging right lays a still copy of Search over the page and moves it with the finger", () => {
  drag(240, false);
  expect(calls).toEqual(["leave"]);
  const g = ghostEl();
  expect(g?.classList.contains("pop")).toBe(true);
  expect(g?.classList.contains("dragging")).toBe(true);
  expect(g?.style.transform).toBe("translateX(200px)");
});

it("released past halfway it carries off, then goes", () => {
  drag(300, true);
  expect(ghostEl()?.style.transform).toBe("translateX(390px)");
  expect(calls).toEqual(["leave"]);
  vi.advanceTimersByTime(400);
  expect(ghostEl()).toBeNull();
});

it("released short and slow it springs back and Search comes back under it", () => {
  drag(100, true);
  expect(ghostEl()?.style.transform).toBe("translateX(0px)");
  expect(calls).toEqual(["leave"]);
  vi.advanceTimersByTime(400);
  expect(calls).toEqual(["leave", "cancel"]);
  expect(ghostEl()).not.toBeNull(); // it stays until Search has landed again
});

it("only on a page with a Back (Search, or a page opened from Browse)", () => {
  hasBack = false;
  drag(300, true);
  expect(calls).toEqual([]);
  expect(ghostEl()).toBeNull();
});

it("leaves the swipe to the instant fallback when motion is reduced", () => {
  stubMedia({ reduced: true });
  drag(300, true);
  vi.unstubAllGlobals();
  expect(calls).toEqual([]);
});

describe("dragging Search in", () => {
  const app = () => document.querySelector(".app") as HTMLElement;
  const left = (to: number, end: boolean, at = 0) => {
    touch("touchstart", content(), 300, 300, at);
    touch("touchmove", content(), 280, 302, at + 10);
    touch("touchmove", content(), to, 304, at + 500);
    if (end) touch("touchend", content(), to, 304, at + 510);
  };

  beforeEach(() => {
    hasBack = false;
    canPush = true;
    document.querySelector(".app")?.insertAdjacentHTML("beforeend", `<div class="view-ghost push"></div>`);
  });

  it("switches to Search and places its screen by the finger, moving the old page aside", () => {
    left(60, false);
    expect(calls).toEqual(["push"]);
    expect(app().dataset["pushDrag"]).toBe("");
    expect(app().style.getPropertyValue("--push")).toBe("170px"); // (1 - 220 / 390) of 390
    expect(ghostEl()?.classList.contains("dragging")).toBe(true);
    expect(ghostEl()?.style.transform).toMatch(/^translateX\(-13\.5/);
  });

  it("released past halfway it settles open, then Search stays", () => {
    left(60, true);
    expect(app().dataset["pushDrag"]).toBe("settle");
    expect(app().style.getPropertyValue("--push")).toBe("0px");
    vi.advanceTimersByTime(400);
    expect(calls).toEqual(["push", "pushed"]);
    expect(app().dataset["pushDrag"]).toBeUndefined();
    expect(ghostEl()).toBeNull();
  });

  it("released short and slow it settles shut and the old page is asked for again", () => {
    left(240, true);
    expect(app().style.getPropertyValue("--push")).toBe("390px");
    vi.advanceTimersByTime(400);
    expect(calls).toEqual(["push", "pushCancel"]);
    // No Search screen ever showed, so nothing waits: the copy and the placing go at once.
    expect(ghostEl()).toBeNull();
    expect(app().dataset["pushDrag"]).toBeUndefined();
  });

  it("only where Search can open (not on Search itself)", () => {
    canPush = false;
    left(100, true);
    expect(calls).not.toContain("push");
  });
});

it("a drag on a task's row moves no page, unless it starts at the screen's edge", () => {
  content().innerHTML = `<div class="task"><div class="task-row"></div></div>`;
  const taskRow = document.querySelector(".task-row") as HTMLElement;
  canPush = true;
  const from = (x: number, to: number) => {
    touch("touchstart", taskRow, x, 300, 0);
    touch("touchmove", taskRow, x + Math.sign(to - x) * 20, 300, 10);
    touch("touchmove", taskRow, to, 300, 500);
    touch("touchcancel", taskRow, to, 300, 510);
  };
  from(100, 300);
  from(300, 100);
  expect(calls).toEqual([]);
  from(10, 200);
  expect(calls).toEqual(["leave"]);
  from(385, 200);
  expect(calls).toEqual(["leave", "push"]);
});
