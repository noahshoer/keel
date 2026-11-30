import { render } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import type { PageGroup, SubHeading } from "../bindings";
import { tasks } from "../ipc/fixtures";
import { TaskNavProvider } from "../taskview/nav";
import { loadCoreForTests } from "../test/wasm";
import { ArrangedList } from "./ArrangedList";

beforeAll(() => {
  loadCoreForTests();
});

const group = (
  key: string,
  heading: { title?: string; starts_title?: boolean; sub?: SubHeading },
  count = 0,
): PageGroup => ({
  key,
  heading: {
    kind: "arranged",
    title: heading.title ?? null,
    starts_title: heading.starts_title ?? false,
    sub: heading.sub ?? null,
  },
  cards: [],
  count,
});

const draw = (groups: PageGroup[]) =>
  render(
    <TaskNavProvider all={tasks}>
      <ArrangedList
        groups={groups}
        today="2026-01-01"
        locations={new Map()}
        page={{ names: true, sectionHeads: true }}
        labels={[]}
        reminders={[]}
        onChanged={() => {}}
      />
    </TaskNavProvider>,
  );

it("draws a title line only where a run starts, and tints a label sub-heading", () => {
  const { container } = draw([
    group("a/b", {
      title: "Home › Chores",
      starts_title: true,
      sub: { text: "errand", label_color: "orange" },
    }),
    group("a/c", { title: "Home › Chores", sub: { text: "No label", label_color: null } }),
  ]);
  expect(container.querySelectorAll(".section-title")).toHaveLength(1);
  const subs = container.querySelectorAll<HTMLElement>(".arrange-sub");
  expect(subs[0]?.style.getPropertyValue("--tint")).toBe("var(--label-orange)");
  expect(subs[0]?.querySelector("svg")).not.toBeNull();
  expect(subs[1]?.querySelector("svg")).toBeNull();
});

it("a title line shows keel-core's count", () => {
  const { container } = draw([group("a", { title: "Home", starts_title: true }, 7)]);
  expect(container.querySelector(".section-title .muted")?.textContent).toBe("7");
});
