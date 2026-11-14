import { expect, it } from "vitest";
import { checkName } from "./checkName";

it("names the task an open circle completes", () => {
  expect(checkName("Pack the bag", false)).toBe("Complete Pack the bag");
});

it("names the task a done circle reopens", () => {
  expect(checkName("Pack the bag", true)).toBe("Reopen Pack the bag");
});

it("keeps a long title whole", () => {
  const long = "Call the dentist about Thursday's appointment ".repeat(7).trim();
  expect(long.length).toBeGreaterThan(300);
  expect(checkName(long, false)).toBe(`Complete ${long}`);
});

it("keeps quotes and emoji as they are", () => {
  expect(checkName("Read “Deep Work” ch. 3", false)).toBe("Complete Read “Deep Work” ch. 3");
  expect(checkName('Say "hi"', false)).toBe('Complete Say "hi"');
  expect(checkName("Water the 🌿 plants", true)).toBe("Reopen Water the 🌿 plants");
});

it("falls back to 'task' when the title is empty or blank", () => {
  expect(checkName("", false)).toBe("Complete task");
  expect(checkName("   ", true)).toBe("Reopen task");
});
