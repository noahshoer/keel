import { describe, expect, it } from "vitest";
import { arrangeMenu, KIND, type MenuAction, menuKey, when } from "./menu";

const run = () => {};
const item = (kind: MenuAction["kind"], label: string): MenuAction => ({ kind, label, icon: null, run });

describe("arrangeMenu", () => {
  it("puts the destructive item last, after one divider, keeping the rest in order", () => {
    const out = arrangeMenu([
      item("destructive", "Delete"),
      item("lead", "Add section"),
      item("action", "Edit"),
    ]);
    expect(out.map((i) => i.label)).toEqual(["Add section", "Edit", "Delete"]);
    expect(out.map((i) => i.divider)).toEqual([false, false, true]);
  });

  it("keeps two destructive items in their order, with the divider only before the first", () => {
    const out = arrangeMenu([item("destructive", "A"), item("action", "Edit"), item("destructive", "B")]);
    expect(out.map((i) => `${i.label}${i.divider ? "|" : ""}`)).toEqual(["Edit", "A|", "B"]);
  });

  it("draws no divider over a destructive item that is alone", () => {
    expect(arrangeMenu([item("destructive", "Delete")])[0]?.divider).toBe(false);
  });
});

it("a toggle is a menuitemcheckbox, everything else a menuitem", () => {
  expect(KIND.toggle.role).toBe("menuitemcheckbox");
  expect([KIND.action, KIND.lead, KIND.destructive].map((k) => k.role)).toEqual([
    "menuitem",
    "menuitem",
    "menuitem",
  ]);
});

it("when keeps an item only when it's shown", () => {
  expect(when(false, item("action", "Streak"))).toEqual([]);
  expect(when(true, item("action", "Streak")).map((i) => i.label)).toEqual(["Streak"]);
});

describe("menuKey", () => {
  it("moves down and up, wrapping at the ends", () => {
    expect(menuKey("ArrowDown", 0, 3)).toBe(1);
    expect(menuKey("ArrowDown", 2, 3)).toBe(0);
    expect(menuKey("ArrowUp", 1, 3)).toBe(0);
    expect(menuKey("ArrowUp", 0, 3)).toBe(2);
  });

  it("Home and End go to the first and last item", () => {
    expect(menuKey("Home", 2, 4)).toBe(0);
    expect(menuKey("End", 0, 4)).toBe(3);
  });

  it("from outside the items (-1), down starts at the first and up at the last", () => {
    expect(menuKey("ArrowDown", -1, 3)).toBe(0);
    expect(menuKey("ArrowUp", -1, 3)).toBe(2);
  });

  it("Tab closes the menu; other keys are left alone", () => {
    expect(menuKey("Tab", 1, 3)).toBe("close");
    expect(menuKey("Enter", 1, 3)).toBeNull();
    expect(menuKey("a", 1, 3)).toBeNull();
  });
});
