import { beforeAll, expect, it } from "vitest";
import { loadCoreForTests } from "../test/wasm";
import { priorityItems } from "./items";

beforeAll(() => {
  loadCoreForTests();
});

it("the priority menu names level 4 'No priority' (keel-core's wording)", () => {
  expect(priorityItems().map((i) => [i.value, i.label])).toEqual([
    ["1", "Priority 1"],
    ["2", "Priority 2"],
    ["3", "Priority 3"],
    ["4", "No priority"],
  ]);
});
