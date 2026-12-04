import { expect, it } from "vitest";
import { nextTabStop } from "./tabTrap";

const el = () => document.createElement("button");
const [a, b, c] = [el(), el(), el()] as [HTMLElement, HTMLElement, HTMLElement];
const outside = document.createElement("div");

it("from the last stop forward goes to the first", () => {
  expect(nextTabStop([a, b, c], c, false)).toBe(a);
});
it("from the first stop backward goes to the last", () => {
  expect(nextTabStop([a, b, c], a, true)).toBe(c);
});
it("inside the sheet the browser moves on its own", () => {
  expect(nextTabStop([a, b, c], b, false)).toBeNull();
  expect(nextTabStop([a, b, c], b, true)).toBeNull();
  expect(nextTabStop([a, b, c], a, false)).toBeNull();
  expect(nextTabStop([a, b, c], c, true)).toBeNull();
});
it("from the sheet itself goes to the first stop, or the last going back", () => {
  expect(nextTabStop([a, b, c], outside, false)).toBe(a);
  expect(nextTabStop([a, b, c], outside, true)).toBe(c);
  expect(nextTabStop([a, b, c], null, false)).toBe(a);
});
it("one stop is where it always goes", () => {
  expect(nextTabStop([a], a, false)).toBe(a);
  expect(nextTabStop([a], a, true)).toBe(a);
});
it("no stops gives null", () => {
  expect(nextTabStop([], outside, false)).toBeNull();
});
