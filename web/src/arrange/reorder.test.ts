import { expect, it } from "vitest";
import { gripKey, reorderTarget, shiftOf } from "./reorder";

// Three 44 px rows: centres at 22, 66, 110.
const centres = [22, 66, 110];

it("reorderTarget: where the dragged row's centre lands among the others", () => {
  expect(reorderTarget(0, centres, 22)).toBe(0);
  expect(reorderTarget(0, centres, 60)).toBe(0);
  expect(reorderTarget(0, centres, 70)).toBe(1);
  expect(reorderTarget(0, centres, 200)).toBe(2);
  expect(reorderTarget(2, centres, 50)).toBe(1);
  expect(reorderTarget(2, centres, -40)).toBe(0);
  expect(reorderTarget(1, centres, 66)).toBe(1);
});

it("shiftOf: the rows between make room for the dragged one", () => {
  // 0 dragged down to 2: rows 1 and 2 move up a row.
  expect([0, 1, 2].map((i) => shiftOf(i, 0, 2, 44))).toEqual([0, -44, -44]);
  // 2 dragged up to 0: rows 0 and 1 move down.
  expect([0, 1, 2].map((i) => shiftOf(i, 2, 0, 44))).toEqual([44, 44, 0]);
  // Not moved: nothing shifts.
  expect([0, 1, 2].map((i) => shiftOf(i, 1, 1, 44))).toEqual([0, 0, 0]);
});

it("gripKey: up and right move a row up, down and left move it down, Home and End to the ends", () => {
  expect(gripKey("ArrowUp", 1, 3)).toBe(0);
  expect(gripKey("ArrowRight", 1, 3)).toBe(0);
  expect(gripKey("ArrowDown", 1, 3)).toBe(2);
  expect(gripKey("ArrowLeft", 1, 3)).toBe(2);
  expect(gripKey("Home", 2, 3)).toBe(0);
  expect(gripKey("End", 0, 3)).toBe(2);
});

it("gripKey: nothing past the ends or for other keys", () => {
  expect(gripKey("ArrowUp", 0, 3)).toBeNull();
  expect(gripKey("ArrowDown", 2, 3)).toBeNull();
  expect(gripKey("Home", 0, 3)).toBeNull();
  expect(gripKey("Enter", 1, 3)).toBeNull();
});
