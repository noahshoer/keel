import { act, renderHook } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import type { Filter } from "../bindings";
import { projects } from "../ipc/fixtures";
import { loadCoreForTests } from "../test/wasm";
import { filterProblems, useQueryCheck } from "./filterQuery";

beforeAll(() => {
  loadCoreForTests();
});

const names = { projects: [], sections: [], labels: [] };

it("reads the query live, without a round trip", () => {
  const { result } = renderHook(() => useQueryCheck("", names));
  expect(result.current.problem).toBeNull();
  act(() => result.current.setQuery("p1 &"));
  expect(result.current.problem).toBe("Expected a filter term");
  act(() => result.current.setQuery("today"));
  expect(result.current.problem).toBeNull();
  expect(result.current.segments.some((s) => s.kind !== null)).toBe(true);
});

it("unhighlight quotes the term ending at the caret", () => {
  const { result } = renderHook(() => useQueryCheck("call mom tomorrow", names));
  let done = false;
  act(() => {
    done = result.current.unhighlight(17);
  });
  expect(done).toBe(true);
  expect(result.current.query).toBe('call mom "tomorrow"');
});

it("help: example terms from keel-core and the line on combining", () => {
  const { result } = renderHook(() => useQueryCheck("", names));
  const texts = result.current.help.examples.map((s) => s.text);
  expect(texts).toContain("today");
  expect(texts).toContain("p1");
  expect(result.current.help.combine).toContain("&");
});

it("insert puts a term at the caret and says where the caret goes", () => {
  const { result } = renderHook(() => useQueryCheck("today & overdue", names));
  let caret = -1;
  act(() => {
    caret = result.current.insert(2, "p1");
  });
  expect(result.current.query).toBe("today & p1 & overdue");
  expect(caret).toBe(10);
});

const filter = (id: string, query: string): Filter => ({
  id,
  name: id,
  query,
  color: "",
  item_order: 0,
  is_favorite: false,
  is_deleted: false,
});

it("filterProblems: only the saved filters that don't read, with why", () => {
  const problems = filterProblems([filter("ok", "#Home & today"), filter("gone", "#Errands & today")], {
    projects,
    sections: [],
    labels: [],
  });
  expect(problems.get("ok")).toBeUndefined();
  expect(problems.get("gone")).toBe("No project named “Errands”.");
});
