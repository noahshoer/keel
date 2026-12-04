import { beforeEach, expect, it } from "vitest";
import { savedShowSubtasks, saveShowSubtasks } from "./showSubtasks";

beforeEach(() => {
  localStorage.clear();
});

it("sub-tasks are hidden by default, and a stray value counts as off", () => {
  expect(savedShowSubtasks()).toBe(false);
  localStorage.setItem("show-subtasks", "yes");
  expect(savedShowSubtasks()).toBe(false);
});

it("a saved choice survives a re-read", () => {
  saveShowSubtasks(true);
  expect(savedShowSubtasks()).toBe(true);
  saveShowSubtasks(false);
  expect(savedShowSubtasks()).toBe(false);
});
