import { expect, it } from "vitest";
import { DEFAULT_RANGE, emptyCompletedText, RANGE_LABEL } from "./completedRange";

it("a page opens on the past week", () => {
  expect(RANGE_LABEL[DEFAULT_RANGE]).toBe("Past week");
});

it("an empty list names the range it looked in", () => {
  expect(emptyCompletedText("Week")).toBe("Nothing completed here in the past week.");
  expect(emptyCompletedText("ThreeMonths")).toBe("Nothing completed here in the past 3 months.");
  expect(emptyCompletedText("All")).toBe("No completed tasks here yet.");
});
