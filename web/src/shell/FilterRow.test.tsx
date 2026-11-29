import { render, screen } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import type { Filter } from "../bindings";
import { loadCoreForTests } from "../test/wasm";
import { FilterRow } from "./FilterForm";

beforeAll(() => {
  loadCoreForTests();
});

const filter: Filter = {
  id: "f1",
  name: "Errands",
  query: "#Errands & today",
  color: "",
  item_order: 0,
  is_favorite: false,
  is_deleted: false,
};

const row = (problem: string | undefined) =>
  render(
    <FilterRow
      filter={filter}
      active={false}
      problem={problem}
      warning={() => ({ title: "", detail: "" })}
      names={{ projects: [], sections: [], labels: [] }}
      onOpen={vi.fn()}
      onSave={vi.fn()}
      onDelete={vi.fn()}
    />,
  );

it("a filter whose query doesn't read shows a warning that says why", () => {
  row("No project named “Errands”.");
  const warn = screen.getByRole("img", { name: "No project named “Errands”." });
  expect(warn.closest(".nav-item")?.querySelector(".nav-warn")).toBe(warn);
});

it("a filter that reads shows none", () => {
  row(undefined);
  expect(document.querySelector(".nav-warn")).toBeNull();
});
