import { expect, it } from "vitest";
import { filterLine } from "./filterLine";

it("counts the matches while the query reads", () => {
  expect(filterLine({ shown: 3, total: 5 }, null)).toBe("3 of 5 tasks match");
});

it("a query that reads but matches nothing keeps the count", () => {
  expect(filterLine({ shown: 0, total: 5 }, null)).toBe("0 of 5 tasks match");
});

it("while the query doesn't read, says it isn't applied and what the page shows", () => {
  expect(filterLine({ shown: 5, total: 5 }, "Expected a filter term")).toBe(
    "Not applied. The page still shows 5 of 5 tasks.",
  );
});
