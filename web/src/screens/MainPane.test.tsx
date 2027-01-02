import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { beforeAll, expect, it, vi } from "vitest";
import { useLoaded } from "../app/load";
import type { View } from "../app/view";
import type { Arrangement, CompletedRange, OrderLevel, SortField } from "../bindings";
import { localToday } from "../clock";
import * as core from "../core";
import { TASK_DROP } from "../gestures/drag";
import { ROW_PRESS } from "../gestures/long-press";
import { addLabel, arrangeView, dispatchAction, renameSection } from "../ipc/actions";
import { viewIds } from "../ipc/fixtures";
import { invoke } from "../ipc/invoke";
import { mockHandlers } from "../ipc/mock";
import { ShowSubtasksContext } from "../lists/showSubtasks";
import { TaskNavProvider } from "../taskview/nav";
import { loadCoreForTests } from "../test/wasm";
import { MainPane } from "./MainPane";

beforeAll(() => {
  loadCoreForTests();
});

/** The pane over the real loader, reloading on every change (as App does). */
// biome-ignore lint/style/useComponentExportOnlyModules: a test harness, never hot-reloaded.
function Harness({
  view,
  showCompleted = false,
  showSubtasks = false,
  tabLayout = false,
}: {
  view: View;
  showCompleted?: boolean;
  showSubtasks?: boolean;
  tabLayout?: boolean;
}) {
  const [reloadKey, setReloadKey] = useState(0);
  const [completed, setCompleted] = useState(showCompleted);
  const [range, setRange] = useState<CompletedRange>("Week");
  const { loaded } = useLoaded(view, completed ? range : null, reloadKey);
  if (loaded === null) return null;
  return (
    <ShowSubtasksContext.Provider value={{ show: showSubtasks, setShow: () => {} }}>
      <TaskNavProvider all={loaded.all}>
        <MainPane
          loaded={loaded}
          showCompleted={completed}
          onToggleCompleted={() => setCompleted((c) => !c)}
          completedRange={range}
          onCompletedRange={setRange}
          tabLayout={tabLayout}
          onBack={null}
          setView={() => {}}
          renameView={() => {}}
          holdName={() => {}}
          onOpenSearch={() => {}}
          onOpenSettings={() => {}}
          motion="fade"
          swap={0}
          addNow={false}
          onAddOpened={() => {}}
          onChanged={() => setReloadKey((k) => k + 1)}
        />
      </TaskNavProvider>
    </ShowSubtasksContext.Provider>
  );
}

const show = async (view: View, showCompleted = false, showSubtasks = false) => {
  const r = render(<Harness view={view} showCompleted={showCompleted} showSubtasks={showSubtasks} />);
  await waitFor(() => expect(r.container.querySelector(".view-title")).not.toBeNull());
  return r;
};
/** The header's View options button (HIG step 15). */
const viewButton = () => screen.getByRole("button", { name: "View options" });
/** Picks an item from View options: Filter, Sort or Show completed. */
const pick = (name: string) => {
  fireEvent.click(viewButton());
  const menu = screen.getByRole("menu", { name: "View options" });
  const item = [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((i) =>
    (i.getAttribute("aria-label") ?? i.textContent ?? "").startsWith(name),
  );
  if (!item) throw new Error(`no ${name} in View options`);
  fireEvent.click(item);
};
/** Whether View options says Filter or Sort is set (its hint), looked at through the menu. */
const isSet = (name: "Filter" | "Sort") => {
  fireEvent.click(viewButton());
  const set = screen.getByRole("menu").querySelector(`[aria-label^="${name}, "]`) !== null;
  fireEvent.click(viewButton());
  return set;
};
const titles = (c: HTMLElement) =>
  [...c.querySelectorAll(".section-title")].map((e) => e.firstChild?.textContent ?? "");
const contents = (c: HTMLElement) => [...c.querySelectorAll(".task-content")].map((e) => e.textContent);

it("today splits overdue from today, rows name their project", async () => {
  const { container } = await show({ kind: "today" });
  expect(container.querySelector(".view-title")?.textContent).toBe("Today");
  expect(titles(container)).toEqual(["Overdue", "Today"]);
  expect(contents(container)).toEqual(["File the taxes", "Do laundry", "Pack for the trip"]);
  // Classes Demo.swift and the sim checks query.
  expect(container.querySelectorAll(".task-row")).toHaveLength(3);
  const laundry = screen.getByText("Do laundry").closest(".task-row");
  expect(laundry?.querySelector(".task-count")?.textContent).toBe("0 of 1");
  expect(laundry?.querySelector(".task-project")?.textContent).toBe("Home / Chores");
});

it("the setting shows sub-tasks under their parents, in dated and project lists", async () => {
  const today = await show({ kind: "today" }, false, true);
  expect(contents(today.container)).toEqual([
    "File the taxes",
    "Do laundry",
    "Wash the sheets",
    "Pack for the trip",
  ]);
  today.unmount();
  const off = await show({ kind: "project", id: "p-trip", name: "Trip" });
  await screen.findByText("Pack for the trip");
  expect(contents(off.container)).toEqual(["Pack for the trip"]);
  off.unmount();
  const on = await show({ kind: "project", id: "p-trip", name: "Trip" }, false, true);
  await screen.findByText("Print the tickets");
  expect(contents(on.container)).toEqual(["Pack for the trip", "Pack the bag", "Socks", "Print the tickets"]);
});

it("upcoming shows the overdue task first, then a group per day", async () => {
  const { container } = await show({ kind: "upcoming" });
  expect(container.querySelector(".view-sub")?.textContent).toBe("Next 14 days");
  expect(titles(container)[0]).toBe("Overdue");
  expect(titles(container)).toHaveLength(3);
  expect(container.querySelector(".view-toggle")).toBeNull();
  expect(contents(container)[0]).toBe("File the taxes");
});

it("a project shows unsectioned tasks, then its sections with counts", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  const blocks = container.querySelectorAll(".section-block");
  expect(blocks).toHaveLength(1);
  const head = blocks[0]?.querySelector(".section-title");
  expect(head?.firstChild?.textContent).toBe("Chores");
  // Top-level tasks only: the laundry card (its sub-task is counted, not listed).
  expect(head?.querySelector(".muted")?.textContent).toBe("1");
  expect(contents(container)).toEqual(["Buy groceries", "Do laundry"]);
  // Always drawn, like "+ Add task": a plus and its label, no hover-only divider.
  const add = container.querySelector(".add-section-row");
  expect(add?.tagName).toBe("BUTTON");
  expect(add?.classList.contains("add-row")).toBe(true);
  expect(add?.textContent).toBe("Add section");
  expect(add?.querySelector(".plus")).not.toBeNull();
  expect(container.querySelector(".add-section-line")).toBeNull();
});

const popup = () => document.body.querySelector<HTMLElement>(".row-menu");

it("a section's ••• says it opens a menu, and Delete comes last after a divider", async () => {
  await show({ kind: "project", id: "p-home", name: "Home" });
  const more = screen.getByLabelText("Section actions");
  expect(more.getAttribute("aria-haspopup")).toBe("menu");
  expect(more.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(more);
  expect(more.getAttribute("aria-expanded")).toBe("true");
  const menu = within(popup() as HTMLElement).getByRole("menu");
  expect([...menu.children].map((c) => c.textContent || c.className)).toEqual([
    "Edit",
    "menu-divider",
    "Delete",
  ]);
});

it.each(["Escape", "Cancel"])(
  "after the delete question, %s hands the focus back to the •••",
  async (how) => {
    await show({ kind: "project", id: "p-home", name: "Home" });
    const more = screen.getByLabelText("Section actions");
    fireEvent.click(more);
    fireEvent.click(within(popup() as HTMLElement).getByText("Delete"));
    expect(document.activeElement?.textContent).toBe("Cancel");
    if (how === "Escape") fireEvent.keyDown(document, { key: "Escape" });
    else fireEvent.click(within(popup() as HTMLElement).getByText("Cancel"));
    expect(popup()).toBeNull();
    expect(document.activeElement).toBe(more);
  },
);

it("a section's ••• opens the project's popup; Edit renames it in place", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  expect(container.querySelector(".section-actions")).toBeNull();
  fireEvent.click(screen.getByLabelText("Section actions"));
  expect(within(popup() as HTMLElement).queryByText("Add section")).toBeNull();
  fireEvent.click(within(popup() as HTMLElement).getByText("Edit"));
  expect(popup()).toBeNull();
  const input = container.querySelector<HTMLInputElement>(".section-name input");
  expect(document.activeElement).toBe(input);
  fireEvent.change(input as HTMLInputElement, { target: { value: "Weekly" } });
  fireEvent.submit(input as HTMLInputElement);
  await waitFor(() => expect(titles(container)).toContain("Weekly"));
});

it("deleting a section asks first, in the popup", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  fireEvent.click(screen.getByLabelText("Section actions"));
  fireEvent.click(within(popup() as HTMLElement).getByText("Delete"));
  // keel-core's question, like a project's: the title, then what goes with it,
  // sub-tasks counted (Do laundry and its Wash the sheets).
  expect(popup()?.querySelector(".confirm-title")?.textContent).toBe("Delete section “Chores”?");
  expect(popup()?.querySelector(".confirm-detail")?.textContent).toBe(
    "Its 2 tasks go too. This can’t be undone.",
  );
  expect(container.querySelector(".confirm-box")).toBeNull();
  fireEvent.click(within(popup() as HTMLElement).getByText("Cancel"));
  expect(popup()).toBeNull();
  expect(container.querySelector(".section-block")).not.toBeNull();
  fireEvent.click(screen.getByLabelText("Section actions"));
  fireEvent.click(within(popup() as HTMLElement).getByText("Delete"));
  fireEvent.click(within(popup() as HTMLElement).getByText("Delete", { selector: "button.btn-danger" }));
  await waitFor(() => expect(container.querySelector(".section-block")).toBeNull());
  expect(await invoke("list_sections", { project_id: "p-home" })).toEqual([]);
});

it("the name fields of a new and a renamed section are the header's own style, not a boxed input", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  fireEvent.click(screen.getByText("Add section"));
  const add = screen.getByPlaceholderText("Name this section, then Enter");
  expect(add.className).toBe("section-name-input");
  expect(add.closest("form")?.className).toBe("section-name section-name-new");
  expect(container.querySelector(".project-input")).toBeNull();
  fireEvent.keyDown(add, { key: "Escape" });
  fireEvent.click(screen.getByLabelText("Section actions"));
  fireEvent.click(within(popup() as HTMLElement).getByText("Edit"));
  const rename = container.querySelector(".section-name input");
  expect(rename?.className).toBe("section-name-input");
  expect(rename?.closest("form")?.className).toBe("section-name");
});

it("adding a section from the divider", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  fireEvent.click(screen.getByText("Add section"));
  const input = screen.getByPlaceholderText("Name this section, then Enter");
  expect(document.activeElement).toBe(input);
  fireEvent.keyDown(input, { key: "Escape" });
  expect(container.querySelector(".add-section-row")).not.toBeNull();
  // Escape hands the focus back to the row it came from.
  expect(document.activeElement).toBe(container.querySelector(".add-section-row"));
  fireEvent.click(screen.getByText("Add section"));
  const again = screen.getByPlaceholderText("Name this section, then Enter");
  fireEvent.change(again, { target: { value: "Garden" } });
  fireEvent.submit(again);
  await waitFor(() => expect(titles(container)).toContain("Garden"));
});

it("a long press or right click on a section's header opens the same popup", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  act(() => {
    container.querySelector(".section-row")?.dispatchEvent(new Event(ROW_PRESS));
  });
  expect(within(popup() as HTMLElement).getByText("Edit")).toBeTruthy();
  expect(within(popup() as HTMLElement).getByText("Delete")).toBeTruthy();
});

it("the project's ••• has Add section first, which opens the name field", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  fireEvent.click(screen.getByRole("button", { name: "Project options" }));
  const entries = [...(popup() as HTMLElement).querySelectorAll(".menu-label")].map((e) => e.textContent);
  expect(entries).toEqual(["Add section", "Edit", "Delete"]);
  fireEvent.click(within(popup() as HTMLElement).getByText("Add section"));
  expect(popup()).toBeNull();
  const input = screen.getByPlaceholderText("Name this section, then Enter");
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: "Garden" } });
  fireEvent.submit(input);
  await waitFor(() => expect(titles(container)).toContain("Garden"));
});

it("a project's own page doesn't name the project or section on its rows", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  await waitFor(() => expect(contents(container)).toContain("Do laundry"));
  expect(container.querySelectorAll(".task-project")).toHaveLength(0);
  // Its date stays on the bottom line (lists.test.tsx covers a row left with no bottom line).
  const groceries = screen.getByText("Buy groceries").closest(".task-row");
  expect(groceries?.querySelector(".task-bottom")?.children.length ?? 0).toBeGreaterThan(0);
});

it("with Show completed on, the room for the floating add button comes after the completed list", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" }, true);
  await waitFor(() => expect(titles(container)).toContain("Completed"));
  const body = container.querySelector(".list-body") as Element;
  expect(body.parentElement?.classList.contains("fab-room")).toBe(true);
  // The room is the page's own bottom padding, so the completed list is its last child.
  expect(body.lastElementChild?.querySelector(".completed")).not.toBeNull();
  expect(container.querySelector(".fab-spacer")).toBeNull();
});

it("a label or filter page's ••• has no Add section", async () => {
  await show({ kind: "label", name: "errand" });
  fireEvent.click(screen.getByRole("button", { name: "Label options" }));
  const entries = [...(popup() as HTMLElement).querySelectorAll(".menu-label")].map((e) => e.textContent);
  expect(entries).toEqual(["Edit", "Delete"]);
});

it("the room for the floating add button is the list body's bottom padding, not an element between the view's add row and its sections", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  expect(container.querySelectorAll(".list-scroll.fab-room > .list-body")).toHaveLength(1);
  expect(container.querySelector(".fab-spacer")).toBeNull();
  const body = container.querySelector(".list-body") as Element;
  expect(body.lastElementChild?.classList.contains("add-section-row")).toBe(true);
});

it("tapping outside the Add section field closes it and brings the row back, dropping what was typed", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  fireEvent.click(screen.getByText("Add section"));
  const input = screen.getByPlaceholderText("Name this section, then Enter");
  fireEvent.change(input, { target: { value: "Garden" } });
  // Inside it: it stays.
  fireEvent.click(input);
  expect(screen.queryByPlaceholderText("Name this section, then Enter")).not.toBeNull();
  fireEvent.click(container.querySelector(".view-title") as HTMLElement);
  expect(screen.queryByPlaceholderText("Name this section, then Enter")).toBeNull();
  expect(container.querySelector(".add-section-row")?.textContent).toBe("Add section");
  fireEvent.click(screen.getByText("Add section"));
  expect((screen.getByPlaceholderText("Name this section, then Enter") as HTMLInputElement).value).toBe("");
  expect(titles(container)).not.toContain("Garden");
});

const drop = (zone: Element | null, taskId: string) =>
  act(() => {
    zone?.dispatchEvent(new CustomEvent(TASK_DROP, { bubbles: true, detail: { taskId } }));
  });

it("a project's sections and its unsectioned tasks are drop zones that move a task in and out", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  const zones = [...container.querySelectorAll("[data-drop-zone]:not([data-drop-new])")];
  expect(
    zones.map((z) => [
      z.getAttribute("data-drop-project"),
      z.getAttribute("data-drop-section"),
      z.getAttribute("data-drop-name"),
    ]),
  ).toEqual([
    ["p-home", "", "Home"],
    ["p-home", "s-chores", "Chores"],
  ]);
  drop(zones[1] ?? null, "t-groceries");
  await waitFor(async () => {
    const t = (await allTasks()).find((x) => x.id === "t-groceries");
    expect(t?.section_id).toBe("s-chores");
  });
  await waitFor(() =>
    expect(container.querySelector(".section-block")?.textContent).toContain("Buy groceries"),
  );
  drop(container.querySelectorAll("[data-drop-zone]")[0] ?? null, "t-groceries");
  await waitFor(async () => {
    const t = (await allTasks()).find((x) => x.id === "t-groceries");
    expect(t?.section_id).toBeNull();
  });
});

it("a dragged task dropped on Add section opens the name field; naming it creates the section and moves the task in", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  const row = container.querySelector(".add-section-row");
  expect(row?.hasAttribute("data-drop-zone")).toBe(true);
  expect(row?.hasAttribute("data-drop-new")).toBe(true);
  expect(row?.getAttribute("data-drop-project")).toBe("p-home");
  drop(row, "t-groceries");
  const input = screen.getByPlaceholderText("Name the new section, then Enter");
  expect(document.activeElement).toBe(input);
  // Nothing has moved yet.
  expect((await allTasks()).find((t) => t.id === "t-groceries")?.section_id).toBeNull();
  fireEvent.change(input, { target: { value: "Garden" } });
  fireEvent.submit(input);
  await waitFor(async () => {
    const garden = (await invoke("list_sections", { project_id: "p-home" })).find((s) => s.name === "Garden");
    expect(garden).toBeDefined();
    expect((await allTasks()).find((t) => t.id === "t-groceries")?.section_id).toBe(garden?.id);
  });
  await waitFor(() => expect(titles(container)).toContain("Garden"));
});

it("a field opened by a drop that is closed again leaves the task where it was and makes no section", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  drop(container.querySelector(".add-section-row"), "t-groceries");
  fireEvent.keyDown(screen.getByPlaceholderText("Name the new section, then Enter"), { key: "Escape" });
  expect(container.querySelector(".add-section-row")).not.toBeNull();
  // A plain tap on the row afterwards is an ordinary Add section, with nothing waiting to move.
  fireEvent.click(screen.getByText("Add section"));
  const input = screen.getByPlaceholderText("Name this section, then Enter");
  fireEvent.change(input, { target: { value: "Later" } });
  fireEvent.submit(input);
  await waitFor(() => expect(titles(container)).toContain("Later"));
  expect((await allTasks()).find((t) => t.id === "t-groceries")?.section_id).toBeNull();
});

const waitingCard = (container: HTMLElement) => container.querySelector<HTMLElement>(".move-preview");
const waitingMark = (container: HTMLElement, id: string) =>
  container.querySelector(`.task[data-menu-id="${id}"]`)?.hasAttribute("data-move-waiting") ?? false;

it("while the new section is named, a copy of the dropped task waits under the field and the original is marked", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  expect(waitingCard(container)).toBeNull();
  drop(container.querySelector(".add-section-row"), "t-groceries");
  expect(waitingCard(container)?.textContent).toContain("Buy groceries");
  expect(waitingCard(container)?.textContent).toContain("Moves here");
  // Under the field, inside the form, so a tap on it doesn't close the field.
  expect(container.querySelector(".section-name-new")?.contains(waitingCard(container))).toBe(true);
  expect(waitingMark(container, "t-groceries")).toBe(true);
  const input = screen.getByPlaceholderText("Name the new section, then Enter");
  fireEvent.change(input, { target: { value: "Garden" } });
  fireEvent.submit(input);
  await waitFor(() => expect(titles(container)).toContain("Garden"));
  expect(waitingCard(container)).toBeNull();
  expect(waitingMark(container, "t-groceries")).toBe(false);
});

it("closing the field takes the waiting copy away and unmarks the original", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  drop(container.querySelector(".add-section-row"), "t-groceries");
  fireEvent.keyDown(screen.getByPlaceholderText("Name the new section, then Enter"), { key: "Escape" });
  expect(waitingCard(container)).toBeNull();
  expect(waitingMark(container, "t-groceries")).toBe(false);
  drop(container.querySelector(".add-section-row"), "t-groceries");
  fireEvent.click(container.querySelector(".view-title") as HTMLElement);
  expect(waitingCard(container)).toBeNull();
  expect(waitingMark(container, "t-groceries")).toBe(false);
  // A plain Add section has no copy.
  fireEvent.click(screen.getByText("Add section"));
  expect(waitingCard(container)).toBeNull();
});

it("a task is draggable at the top level only, and a project without sections has only Add section to drop on", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  const draggable = [...container.querySelectorAll(".task[data-draggable]")].map((t) =>
    t.getAttribute("data-menu-id"),
  );
  expect(draggable).toContain("t-groceries");
  expect(draggable).not.toContain("t-sheets");
  // With no sections, the only place to drop is Add section: it starts the first one.
  const none = await show({ kind: "project", id: "p-trip", name: "Trip" });
  const zones = [...none.container.querySelectorAll("[data-drop-zone]")];
  expect(zones.map((z) => z.className)).toEqual(["add-row add-section-row"]);
});

it("a filter with two comma groups titles both", async () => {
  const { container } = await show({ kind: "filter", id: "f", name: "Two", query: "p1, today" });
  expect(container.querySelector(".view-sub")?.className).toBe("view-sub mono");
  expect([...container.querySelectorAll(".section-title .mono")].map((e) => e.textContent)).toEqual([
    "p1",
    "today",
  ]);
  const single = await show({ kind: "filter", id: "f-p1", name: "Important", query: "p1" });
  expect(single.container.querySelector(".section-title")).toBeNull();
});

it("a filter page's ••• is named Filter options", async () => {
  await show({ kind: "filter", id: "f-p1", name: "Important", query: "p1" });
  expect(screen.getByRole("button", { name: "Filter options" })).toBeTruthy();
});

it("a saved filter that can't run says why", async () => {
  const { container } = await show({ kind: "filter", id: "f-bad", name: "Broken", query: "p1 &" });
  expect(container.querySelector(".filter-problem.big-problem")?.textContent).toBe(
    "This filter can’t run: expected a term after '&'",
  );
  expect(container.querySelector(".empty")).toBeNull();
});

it("a saved filter naming a missing project says so and still lists the rest", async () => {
  const { container } = await show({ kind: "filter", id: "f-gone", name: "Gone", query: "#Gone, today" });
  const line = container.querySelector(".filter-problem.view-problem");
  expect(line?.textContent).toBe("No project named “Gone”.");
  expect(container.querySelector(".big-problem")).toBeNull();
  expect([...container.querySelectorAll(".section-title .mono")].map((e) => e.textContent)).toEqual([
    "#Gone",
    "today",
  ]);
  expect(container.querySelectorAll(".task-row").length).toBeGreaterThan(0);
  // A query whose names all exist has no such line.
  const fine = await show({ kind: "filter", id: "f-p1", name: "Important", query: "p1" });
  expect(fine.container.querySelector(".view-problem")).toBeNull();
});

it("show completed lists the view's completed tasks", async () => {
  const { container } = await show({ kind: "today" });
  pick("Show completed");
  await waitFor(() => expect(titles(container)).toContain("Completed"));
  const done = container.querySelector(".task.completed");
  expect(done && within(done as HTMLElement).getByText("Take out the bins")).toBeTruthy();
});

it("a project page's Completed heading has a menu for how far back it reaches", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  pick("Show completed");
  const menu = await screen.findByRole("button", { name: "Completed in, Past week" });
  fireEvent.click(menu);
  const items = screen.getAllByRole("menuitemcheckbox").map((i) => i.textContent);
  expect(items).toEqual(["Past week", "All time"]);
  fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "All time" }));
  await screen.findByRole("button", { name: "Completed in, All time" });
  expect(container.querySelector(".task.completed")).not.toBeNull();
});

it("Today's Completed heading has no range menu", async () => {
  const { container } = await show({ kind: "today" });
  pick("Show completed");
  await waitFor(() => expect(titles(container)).toContain("Completed"));
  expect(container.querySelector(".completed-range")).toBeNull();
});

it("Show completed is a checkbox item in View options that says whether it's on", async () => {
  await show({ kind: "today" });
  fireEvent.click(viewButton());
  expect(screen.getByRole("menuitemcheckbox", { name: "Show completed" }).getAttribute("aria-checked")).toBe(
    "false",
  );
  fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Show completed" }));
  expect(screen.queryByRole("menu")).toBeNull();
  await waitFor(() => {
    fireEvent.click(viewButton());
    const on = screen.getByRole("menuitemcheckbox", { name: "Show completed" }).getAttribute("aria-checked");
    fireEvent.click(viewButton());
    expect(on).toBe("true");
  });
});

it("a different view opens at the top with the full title", async () => {
  const { container, rerender } = await show({ kind: "today" });
  const list = container.querySelector(".list-scroll") as HTMLElement;
  const head = container.querySelector(".view-head") as HTMLElement;
  list.scrollTop = 400;
  head.setAttribute("data-list-under", "true");
  rerender(<Harness view={{ kind: "inbox" }} />);
  await waitFor(() => expect(container.querySelector(".view-title")?.textContent).toBe("Inbox"));
  expect(list.scrollTop).toBe(0);
  expect(head.getAttribute("data-list-under")).toBe("false");
});

it("Today's top bar carries its date under the small title; other pages' don't", async () => {
  const today = await show({ kind: "today" });
  const sub = today.container.querySelector(".view-head > .head-sub") as HTMLElement;
  expect(sub.textContent).toBe(today.container.querySelector(".list-body .view-sub")?.textContent);
  expect(sub.getAttribute("aria-hidden")).toBe("true");
  today.unmount();
  const inbox = await show({ kind: "inbox" });
  expect(inbox.container.querySelector(".head-sub")).toBeNull();
});

it("draws the large title at the top of the list, hidden from screen readers (the header's is the heading)", async () => {
  const { container } = await show({ kind: "inbox" });
  const large = container.querySelector(".list-body > .large-title") as HTMLElement;
  expect(large.textContent).toBe("Inbox");
  expect(large.getAttribute("aria-hidden")).toBe("true");
  expect(container.querySelector(".list-body")?.firstElementChild).toBe(large);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Inbox");
});

it("the same view reloading keeps its place", async () => {
  const { container } = await show({ kind: "today" });
  const list = container.querySelector(".list-scroll") as HTMLElement;
  list.scrollTop = 400;
  pick("Show completed");
  await waitFor(() => expect(titles(container)).toContain("Completed"));
  expect(list.scrollTop).toBe(400);
});

const scrollTo = (list: HTMLElement, top: number) => {
  list.scrollTop = top;
  fireEvent.scroll(list);
};

it("coming back from Search keeps the list's place", async () => {
  const { container, rerender } = await show({ kind: "today" });
  const list = container.querySelector(".list-scroll") as HTMLElement;
  scrollTo(list, 400);
  rerender(<Harness view={{ kind: "search" }} />);
  await waitFor(() => expect(container.querySelector(".view-title")?.textContent).toBe("Search"));
  expect(list.scrollTop).toBe(0);
  rerender(<Harness view={{ kind: "today" }} />);
  await waitFor(() => expect(container.querySelector(".view-title")?.textContent).toBe("Today"));
  expect(list.scrollTop).toBe(400);
});

it("going from Search to a different view opens it at the top", async () => {
  const { container, rerender } = await show({ kind: "today" });
  const list = container.querySelector(".list-scroll") as HTMLElement;
  scrollTo(list, 400);
  rerender(<Harness view={{ kind: "search" }} />);
  await waitFor(() => expect(container.querySelector(".view-title")?.textContent).toBe("Search"));
  rerender(<Harness view={{ kind: "inbox" }} />);
  await waitFor(() => expect(container.querySelector(".view-title")?.textContent).toBe("Inbox"));
  expect(list.scrollTop).toBe(0);
});

it("renaming the project being viewed keeps its place", async () => {
  const { container, rerender } = await show({ kind: "project", id: "p-home", name: "Home" });
  const list = container.querySelector(".list-scroll") as HTMLElement;
  scrollTo(list, 400);
  rerender(<Harness view={{ kind: "project", id: "p-home", name: "House" }} />);
  await waitFor(() => expect(container.querySelector(".view-title")?.textContent).toBe("House"));
  expect(list.scrollTop).toBe(400);
});

it("an empty inbox says so", async () => {
  await invoke("dispatch", { cmd: { uuid: "u", action: { type: "task_delete", id: "t-inbox" } } });
  await invoke("dispatch", { cmd: { uuid: "v", action: { type: "task_delete", id: "t-taxes" } } });
  const { container } = await show({ kind: "inbox" });
  expect(container.querySelector(".empty .big")?.textContent).toBe("No tasks yet.");
});

it("completing a row removes it once the view reloads", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const { container } = await show({ kind: "today" });
    const row = screen.getByText("File the taxes").closest(".task-row");
    fireEvent.click(row?.querySelector("button.check") as HTMLButtonElement);
    await act(async () => vi.advanceTimersByTimeAsync(800));
    await waitFor(() => expect(contents(container)).not.toContain("File the taxes"));
    expect(titles(container)).toEqual([]);
  } finally {
    vi.useRealTimers();
  }
});

const allTasks = () => invoke("all_tasks", {});
const titleField = () =>
  screen.getByPlaceholderText(
    "Task name — try “Call mom tomorrow 5pm p1 #Home @phone”",
  ) as HTMLTextAreaElement;

it("+ Add task opens the editor focused; Enter adds a task due today and stays open", async () => {
  const { container } = await show({ kind: "today" });
  const row = container.querySelector(".add-task-row.view-add") as HTMLElement;
  fireEvent.click(row);
  const title = titleField();
  expect(document.activeElement).toBe(title);
  fireEvent.change(title, { target: { value: "Water plants" } });
  await act(async () => {
    fireEvent.keyDown(title, { key: "Enter" });
  });
  await waitFor(async () => expect((await allTasks()).some((t) => t.content === "Water plants")).toBe(true));
  const added = (await allTasks()).find((t) => t.content === "Water plants");
  expect(added?.due?.date).toBe(localToday());
  expect(titleField().value).toBe("");
});

it("a project's add row puts the task in it and lists it", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  // The project's own row comes before its sections; each section has one too.
  const rows = container.querySelectorAll(".add-task-row");
  expect(rows).toHaveLength(2);
  expect(rows[0]?.classList.contains("view-add")).toBe(true);
  fireEvent.click(rows[0] as HTMLElement);
  fireEvent.change(titleField(), { target: { value: "Fix the gate" } });
  await act(async () => {
    fireEvent.keyDown(titleField(), { key: "Enter" });
  });
  await waitFor(() => expect(contents(container)).toContain("Fix the gate"));
  expect((await allTasks()).find((t) => t.content === "Fix the gate")?.project_id).toBe("p-home");
});

it("a section's add row adds into the section", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  const block = container.querySelector(".section-block") as HTMLElement;
  fireEvent.click(within(block).getByText("Add task"));
  fireEvent.change(titleField(), { target: { value: "Iron shirts" } });
  await act(async () => {
    fireEvent.keyDown(titleField(), { key: "Enter" });
  });
  await waitFor(async () => {
    const t = (await allTasks()).find((x) => x.content === "Iron shirts");
    expect(t?.section_id).toBe("s-chores");
  });
});

it("a label view's add carries the label", async () => {
  const { container } = await show({ kind: "label", name: "errand" });
  fireEvent.click(container.querySelector(".add-task-row") as HTMLElement);
  fireEvent.change(titleField(), { target: { value: "Post the letter" } });
  await act(async () => {
    fireEvent.keyDown(titleField(), { key: "Enter" });
  });
  await waitFor(async () =>
    expect((await allTasks()).find((t) => t.content === "Post the letter")?.labels).toEqual(["errand"]),
  );
});

it("Cancel collapses the editor; Search has no add row", async () => {
  const { container, unmount } = await show({ kind: "inbox" });
  fireEvent.click(container.querySelector(".add-task-row") as HTMLElement);
  fireEvent.click(screen.getByText("Cancel"));
  expect(container.querySelector(".editor")).toBeNull();
  expect(container.querySelector(".add-task-row")).not.toBeNull();
  unmount();
  const search = await show({ kind: "search" });
  expect(search.container.querySelector(".add-task-row")).toBeNull();
});

// Arranged pages (issue #7).
const homePlace = { kind: "project", id: "p-home" } as const;
const arrangement = (a: Partial<{ filter: string; groups: SortField[]; order: OrderLevel[] }>) => ({
  filter: "",
  groups: [],
  order: [],
  ...a,
});
const addTask = (content: string, extra: Record<string, unknown> = {}) =>
  dispatchAction({ type: "task_add", project_id: "p-home", content, ...extra } as never);

/** `.list-body`'s markup with the dates (which follow the day the test runs) blanked (one in another year names it). */
const bodyHtml = (c: HTMLElement) =>
  (c.querySelector(".list-body")?.outerHTML ?? "")
    .replace(/\b\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b(?: \d{4}\b)?/g, "D MON")
    .replace(/\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/g, "WEEKDAY");

// The stored snapshots were checked against the same fixtures rendered at 6cc02fa, before
// the feature: the list body is identical there.
it("an untouched page's list body is the one it had before the feature", async () => {
  const today = await show({ kind: "today" });
  await waitFor(() => expect(today.container.querySelector(".task-row")).not.toBeNull());
  expect(bodyHtml(today.container)).toMatchSnapshot("today");
  today.unmount();
  const project = await show({ kind: "project", id: "p-home", name: "Home" });
  await waitFor(() => expect(project.container.querySelector(".task-row")).not.toBeNull());
  expect(bodyHtml(project.container)).toMatchSnapshot("project with sections");
});

it("every list page is drawn from keel-core's pageCards, not grouped here", async () => {
  // keel-core's date groups and arrangements are no longer exported; cards is, for tests.
  const spies = [vi.spyOn(core, "cards")];
  const drawn = vi.spyOn(core, "pageCards");
  try {
    await arrangeView(homePlace, arrangement({ groups: ["label"] }));
    const views: View[] = [
      { kind: "today" },
      { kind: "upcoming" },
      { kind: "inbox" },
      { kind: "project", id: "p-home", name: "Home" },
      { kind: "label", name: "errand" },
      { kind: "filter", id: "f-important", name: "Important", query: "p1" },
    ];
    for (const v of views) {
      const r = await show(v);
      await waitFor(() => expect(r.container.querySelector(".task-row")).not.toBeNull());
      r.unmount();
    }
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    expect(drawn).toHaveBeenCalled();
  } finally {
    for (const spy of [...spies, drawn]) spy.mockRestore();
  }
});

it("untouched page is unchanged", async () => {
  const drawn = vi.spyOn(core, "pageCards");
  try {
    const today = await show({ kind: "today" });
    expect(today.container.querySelector(".arrange-sub, .arrange-empty")).toBeNull();
    today.unmount();
    const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
    expect(container.querySelector(".arrange-sub")).toBeNull();
    expect(container.querySelector(".arrange-empty")).toBeNull();
    expect(container.querySelectorAll(".add-section-row")).toHaveLength(1);
    expect(container.querySelectorAll(".add-task-row")).toHaveLength(2);
    // Nothing about an arrangement is asked of keel-core.
    expect(drawn.mock.calls.every(([input]) => input.arrangement === null)).toBe(true);
  } finally {
    drawn.mockRestore();
  }
});

it("order only keeps sections", async () => {
  await dispatchAction({ type: "task_update", id: "t-laundry", priority: "None" } as never);
  await addTask("Urgent chore", { section_id: "s-chores", priority: "P1" });
  await arrangeView(homePlace, arrangement({ order: [{ field: "priority", reversed: false }] }));
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  expect(titles(container)).toEqual(["Chores"]);
  const block = container.querySelector(".section-block") as HTMLElement;
  expect(block.querySelector(".task-content")?.textContent).toBe("Urgent chore");
});

it("headings replace sections", async () => {
  await arrangeView(homePlace, arrangement({ groups: ["label"] }));
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  expect(titles(container)).toEqual(["errand", "No label"]);
  expect(container.querySelector(".add-section-row")).toBeNull();
  expect(container.querySelector(".section-block")).toBeNull();
  expect(container.querySelectorAll(".add-task-row")).toHaveLength(1);
});

it("a project page headed by label keeps each row's section; headed by section it doesn't repeat it", async () => {
  await arrangeView(homePlace, arrangement({ groups: ["label"] }));
  const labelled = await show({ kind: "project", id: "p-home", name: "Home" });
  const laundry = () => screen.getByText("Do laundry").closest(".task-row");
  expect(laundry()?.querySelector(".task-project")?.textContent).toBe("Chores");
  labelled.unmount();
  await arrangeView(homePlace, arrangement({ groups: ["section"] }));
  const sectioned = await show({ kind: "project", id: "p-home", name: "Home" });
  await waitFor(() => expect(titles(sectioned.container)).toContain("Chores"));
  expect(sectioned.container.querySelectorAll(".task-project")).toHaveLength(0);
});

it("today grouped like Noah's example", async () => {
  await addLabel("phone");
  const [chores] = await invoke("list_sections", { project_id: "p-home" });
  await renameSection(chores?.id as string, "Kitchen");
  await dispatchAction({ type: "task_update", id: "t-laundry", labels: ["errand", "phone"] } as never);
  await arrangeView({ kind: "today" }, arrangement({ groups: ["project", "section", "label"] }));
  const { container } = await show({ kind: "today" });
  expect(titles(container)).toContain("Home › Kitchen");
  expect([...container.querySelectorAll(".arrange-sub")].map((e) => e.textContent)).toEqual([
    "No label",
    "errand",
    "phone",
    "No label",
    "errand",
  ]);
});

it("two-label task shows twice and leaves twice", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    await addLabel("phone");
    await dispatchAction({ type: "task_update", id: "t-laundry", labels: ["errand", "phone"] } as never);
    await arrangeView(homePlace, arrangement({ groups: ["label"] }));
    const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
    const laundry = () => contents(container).filter((c) => c === "Do laundry");
    expect(laundry()).toHaveLength(2);
    const row = screen.getAllByText("Do laundry")[0]?.closest(".task-row");
    fireEvent.click(row?.querySelector("button.check") as HTMLButtonElement);
    await act(async () => vi.advanceTimersByTimeAsync(800));
    await waitFor(() => expect(laundry()).toHaveLength(0));
    expect(errors.mock.calls.map((c) => String(c[0])).filter((m) => m.includes("same key"))).toEqual([]);
  } finally {
    vi.useRealTimers();
    errors.mockRestore();
  }
});

it("the menu offers Add section unless headings replace sections", async () => {
  const home = { kind: "project", id: "p-home", name: "Home" } as const;
  const first = await show(home);
  fireEvent.click(screen.getByRole("button", { name: "Project options" }));
  expect(within(popup() as HTMLElement).queryByText("Add section")).not.toBeNull();
  first.unmount();
  await arrangeView(homePlace, arrangement({ order: [{ field: "priority", reversed: false }] }));
  const ordered = await show(home);
  fireEvent.click(screen.getByRole("button", { name: "Project options" }));
  expect(within(popup() as HTMLElement).queryByText("Add section")).not.toBeNull();
  ordered.unmount();
  await arrangeView(homePlace, arrangement({ groups: ["label"] }));
  await show(home);
  fireEvent.click(screen.getByRole("button", { name: "Project options" }));
  expect(within(popup() as HTMLElement).queryByText("Add section")).toBeNull();
});

it("nothing matches", async () => {
  await arrangeView(homePlace, arrangement({ filter: "p2" }));
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  expect(screen.getByText("No tasks match this filter.")).not.toBeNull();
  expect(container.querySelectorAll(".add-task-row")).toHaveLength(1);
  expect(container.querySelector(".empty")).toBeNull();
});

it("upcoming order only keeps days", async () => {
  // Call the dentist (no priority) also falls today and, unsorted, comes before the P2 laundry.
  await dispatchAction({
    type: "task_update",
    id: "t-inbox",
    priority: "None",
    due: { date: localToday() },
  } as never);
  await dispatchAction({ type: "task_update", id: "t-laundry", priority: "P2" } as never);
  viewIds.upcoming.unshift("t-inbox");
  try {
    const before = await show({ kind: "upcoming" });
    const days = titles(before.container);
    expect(contents(before.container)).toEqual([
      "File the taxes",
      "Call the dentist",
      "Do laundry",
      "Pack for the trip",
      "Buy groceries",
    ]);
    before.unmount();
    await arrangeView({ kind: "upcoming" }, arrangement({ order: [{ field: "priority", reversed: false }] }));
    const { container } = await show({ kind: "upcoming" });
    // The days stay in date order: overdue, today, tomorrow.
    expect(days[0]).toBe("Overdue");
    expect(days).toHaveLength(3);
    expect(titles(container)).toEqual(days);
    expect(container.querySelector(".arrange-sub")).toBeNull();
    // Inside the day, by priority: the P2 laundry now comes before the unprioritised dentist.
    expect(contents(container)).toEqual([
      "File the taxes",
      "Do laundry",
      "Call the dentist",
      "Pack for the trip",
      "Buy groceries",
    ]);
  } finally {
    viewIds.upcoming.shift();
  }
});

// Header icons and chips (issue #7).
it("View options is on lists, not on Search, and isn't tinted on an untouched page", async () => {
  const search = await show({ kind: "search" });
  expect(screen.queryByRole("button", { name: "View options" })).toBeNull();
  search.unmount();
  const { container } = await show({ kind: "today" });
  expect(screen.queryByLabelText("Filter")).toBeNull();
  expect(screen.queryByLabelText("Sort")).toBeNull();
  expect(viewButton().classList.contains("on")).toBe(false);
  expect(isSet("Filter")).toBe(false);
  expect(isSet("Sort")).toBe(false);
  expect(container.querySelector(".arrange-bar")).toBeNull();
});

it("the header's buttons on each page, on the phone and wider", async () => {
  const header = (c: HTMLElement) =>
    [...c.querySelectorAll("main.main .view-head > button")].map((b) => b.getAttribute("aria-label"));
  const pages: [View, string[]][] = [
    [{ kind: "today" }, ["View options"]],
    [{ kind: "inbox" }, ["View options"]],
    [{ kind: "upcoming" }, ["View options"]],
    [{ kind: "project", id: "p-home", name: "Home" }, ["View options", "Project options"]],
    [{ kind: "label", name: "errand" }, ["View options", "Label options"]],
    [{ kind: "filter", id: "f-p1", name: "Important", query: "p1" }, ["View options", "Filter options"]],
    [{ kind: "search" }, ["Show completed"]],
  ];
  for (const tabLayout of [true, false])
    for (const [view, buttons] of pages) {
      const r = render(<Harness view={view} tabLayout={tabLayout} />);
      await waitFor(() => expect(r.container.querySelector(".view-title")).not.toBeNull());
      const wanted = tabLayout || view.kind === "search" ? buttons : [...buttons, "Search"];
      expect(header(r.container), `${view.kind} ${tabLayout ? "phone" : "wide"}`).toEqual(wanted);
      r.unmount();
    }
});

it("View options offers Show completed only where the page has a completed list", async () => {
  const items = () => {
    fireEvent.click(viewButton());
    const names = [...screen.getByRole("menu").querySelectorAll('[role^="menuitem"]')].map(
      (i) => i.textContent,
    );
    fireEvent.click(viewButton());
    return names;
  };
  for (const [view, wanted] of [
    [{ kind: "today" }, ["Filter", "Sort", "Show completed"]],
    [{ kind: "upcoming" }, ["Filter", "Sort"]],
    [{ kind: "filter", id: "f-p1", name: "Important", query: "p1" }, ["Filter", "Sort"]],
  ] as [View, string[]][]) {
    const r = await show(view);
    expect(items(), view.kind).toEqual(wanted);
    r.unmount();
  }
});

it("a filter shows its chip and tints View options; clearing keeps the sort", async () => {
  const order = [{ field: "priority", reversed: false }] as OrderLevel[];
  await arrangeView(homePlace, arrangement({ filter: "p1", order }));
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  const texts = [...container.querySelectorAll(".arrange-chip-text")].map((e) => e.textContent);
  expect(texts).toEqual(["p1", core.arrangementSummary(arrangement({ order }))]);
  expect(container.querySelector(".arrange-chip.problem")).toBeNull();
  expect(isSet("Filter")).toBe(true);
  expect(isSet("Sort")).toBe(true);
  expect(viewButton().classList.contains("on")).toBe(true);
  // First under the large title.
  expect(container.querySelector(".list-body > .large-title")?.nextElementSibling?.className).toBe(
    "arrange-bar",
  );
  fireEvent.click(screen.getByLabelText("Clear filter"));
  await waitFor(() => expect(screen.queryByLabelText("Clear filter")).toBeNull());
  expect(screen.getByLabelText("Reset sort")).not.toBeNull();
  expect(isSet("Filter")).toBe(false);
});

it("resetting the sort keeps the filter", async () => {
  await arrangeView(homePlace, arrangement({ filter: "p1", groups: ["label"] }));
  await show({ kind: "project", id: "p-home", name: "Home" });
  fireEvent.click(screen.getByLabelText("Reset sort"));
  await waitFor(() => expect(screen.queryByLabelText("Reset sort")).toBeNull());
  expect(screen.getByLabelText("Clear filter")).not.toBeNull();
  expect(isSet("Sort")).toBe(false);
});

it("a broken remembered filter marks the chip and the list still shows every task", async () => {
  await arrangeView({ kind: "today" }, arrangement({ filter: "p1 &" }));
  const { container } = await show({ kind: "today" });
  const chip = container.querySelector(".arrange-chip") as HTMLElement;
  expect(chip.classList.contains("problem")).toBe(true);
  expect(chip.title).not.toBe("");
  expect(contents(container)).toEqual(["File the taxes", "Do laundry", "Pack for the trip"]);
});

// The filter panel (issue #7).
it("typing a filter narrows the list behind the panel before anything is saved", async () => {
  await dispatchAction({ type: "task_update", id: "t-laundry", priority: "None" } as never);
  await addTask("Urgent chore", { priority: "P1" });
  const sent: string[] = [];
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  const before = contents(container);
  expect(before).toContain("Urgent chore");
  expect(before.length).toBeGreaterThan(1);
  const real = window.__TAURI__?.core.invoke;
  if (real && window.__TAURI__) {
    window.__TAURI__.core.invoke = (cmd, args) => {
      if (cmd === "dispatch") sent.push(cmd);
      return real(cmd, args);
    };
  }
  pick("Filter");
  const field = await screen.findByLabelText("Query");
  fireEvent.change(field, { target: { value: "p1" } });
  await waitFor(() => expect(contents(container)).toEqual(["Urgent chore"]));
  expect(sent).toEqual([]);
  expect(screen.getByText(/^1 of \d+ tasks match$/)).not.toBeNull();
  // Closing saves it.
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(isSet("Filter")).toBe(true));
  expect(contents(container)).toEqual(["Urgent chore"]);
  if (real && window.__TAURI__) window.__TAURI__.core.invoke = real;
});

it("an unsaved preview is dropped when the panel closes without a valid draft", async () => {
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  const before = contents(container);
  pick("Filter");
  fireEvent.change(await screen.findByLabelText("Query"), { target: { value: "p1 &" } });
  expect(contents(container)).toEqual(before);
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(contents(container)).toEqual(before);
  expect(isSet("Filter")).toBe(false);
});

const follows = (a: Element | null, b: Element | null) =>
  a !== null && b !== null && Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

it("the chips sit under the subtitle", async () => {
  await arrangeView({ kind: "today" }, arrangement({ filter: "p1" }));
  const { container } = await show({ kind: "today" });
  expect(container.querySelector(".view-sub")).not.toBeNull();
  expect(follows(container.querySelector(".view-sub"), container.querySelector(".arrange-bar"))).toBe(true);
});

it("on a saved filter's page the chips sit under its query line", async () => {
  await arrangeView(
    { kind: "filter", id: "f-p1" },
    arrangement({ order: [{ field: "priority", reversed: false }] }),
  );
  const { container } = await show({ kind: "filter", id: "f-p1", name: "Important", query: "p1" });
  expect(container.querySelector(".view-sub")?.textContent).toBe("p1");
  expect(follows(container.querySelector(".view-sub"), container.querySelector(".arrange-bar"))).toBe(true);
});

it("a filtered section's delete warning counts everything the section holds", async () => {
  await dispatchAction({ type: "task_update", id: "t-laundry", priority: "None" } as never);
  await addTask("Urgent chore", { section_id: "s-chores", priority: "P1" });
  await arrangeView(homePlace, arrangement({ filter: "p1" }));
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  const block = container.querySelector(".section-block") as HTMLElement;
  expect(block.querySelector(".section-title .muted")?.textContent).toBe("1");
  fireEvent.click(screen.getByLabelText("Section actions"));
  fireEvent.click(within(popup() as HTMLElement).getByText("Delete"));
  expect(popup()?.querySelector(".confirm-detail")?.textContent).toBe(
    "Its 3 tasks go too. This can’t be undone.",
  );
});

const choice = (field: string) => {
  const c = core.sortChoices().find((x) => x.field === field);
  if (!c) throw new Error(field);
  return c;
};

/** Slows every arrangement save by `ms` and records what was sent, in the order it arrived. */
const slowSaves = (ms: number) => {
  const sent: Arrangement[] = [];
  const real = mockHandlers.dispatch;
  const spy = vi.spyOn(mockHandlers, "dispatch").mockImplementation(async (args) => {
    const action = args.cmd.action;
    if (action.type === "view_arrange") {
      await new Promise((r) => setTimeout(r, ms));
      sent.push(structuredClone(action.arrangement));
    }
    return real(args);
  });
  return { sent, restore: () => spy.mockRestore() };
};

it("two quick moves down by the grip in the sort panel move a row two places", async () => {
  const levels: OrderLevel[] = [
    { field: "priority", reversed: false },
    { field: "due_date", reversed: false },
    { field: "label", reversed: false },
  ];
  await arrangeView(homePlace, arrangement({ order: levels }));
  const slow = slowSaves(40);
  try {
    await show({ kind: "project", id: "p-home", name: "Home" });
    pick("Sort");
    const down = choice("priority").name;
    fireEvent.keyDown(await screen.findByRole("slider", { name: `Reorder ${down}` }), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("slider", { name: `Reorder ${down}` }), { key: "ArrowDown" });
    await waitFor(() => expect(slow.sent).toHaveLength(2));
    expect(slow.sent[1]?.order.map((o) => o.field)).toEqual(["due_date", "label", "priority"]);
    const rows = [...document.querySelectorAll(".sort-row .sort-name")].map((e) => e.textContent);
    expect(rows[2]).toBe(down);
  } finally {
    slow.restore();
  }
});

it("a double tap on a direction ends where it began, and quick adds both stay", async () => {
  await arrangeView(homePlace, arrangement({ order: [{ field: "priority", reversed: false }] }));
  const slow = slowSaves(40);
  try {
    await show({ kind: "project", id: "p-home", name: "Home" });
    pick("Sort");
    const priority = choice("priority");
    // Through the direction menu: to the reversed direction and straight back.
    fireEvent.click(
      await screen.findByRole("button", { name: `${priority.name} order, ${priority.order_label}` }),
    );
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: priority.reversed_label }));
    fireEvent.click(
      screen.getByRole("button", { name: `${priority.name} order, ${priority.reversed_label}` }),
    );
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: priority.order_label }));
    await waitFor(() => expect(slow.sent).toHaveLength(2));
    expect(slow.sent[1]?.order).toEqual([{ field: "priority", reversed: false }]);
    // Add group then Add order, back to back.
    fireEvent.click(screen.getByRole("button", { name: "Add group" }));
    fireEvent.click(screen.getByRole("button", { name: choice("label").name }));
    fireEvent.click(screen.getByRole("button", { name: "Add order" }));
    fireEvent.click(screen.getByRole("button", { name: choice("due_date").name }));
    await waitFor(() => expect(slow.sent).toHaveLength(4));
    expect(slow.sent[3]?.groups).toEqual(["label"]);
    expect(slow.sent[3]?.order.map((o) => o.field)).toEqual(["priority", "due_date"]);
  } finally {
    slow.restore();
  }
});

it("a chip opens the filter panel with the field focused, and closing returns focus to View options", async () => {
  await arrangeView(homePlace, arrangement({ filter: "p1" }));
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  fireEvent.click(container.querySelector(".arrange-chip-main") as HTMLElement);
  const field = await screen.findByLabelText("Query");
  expect(document.activeElement).toBe(field);
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(viewButton());
  pick("Sort");
  expect(screen.getByRole("dialog").getAttribute("aria-modal")).toBe("true");
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(viewButton());
});

it("closing the filter panel keeps the draft's result on the page until the save has landed", async () => {
  await dispatchAction({ type: "task_update", id: "t-laundry", priority: "None" } as never);
  await addTask("Urgent chore", { priority: "P1" });
  const slow = slowSaves(60);
  try {
    const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
    expect(contents(container).length).toBeGreaterThan(1);
    pick("Filter");
    fireEvent.change(await screen.findByLabelText("Query"), { target: { value: "p1" } });
    await waitFor(() => expect(contents(container)).toEqual(["Urgent chore"]));
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(slow.sent).toHaveLength(0);
    expect(contents(container)).toEqual(["Urgent chore"]);
    await waitFor(() => expect(slow.sent).toHaveLength(1));
    await waitFor(() => expect(isSet("Filter")).toBe(true));
    expect(contents(container)).toEqual(["Urgent chore"]);
  } finally {
    slow.restore();
  }
});

it("a project filtered down to a sub-task shows it under its parent, and the count is the cards drawn", async () => {
  const untouched = await show({ kind: "project", id: "p-home", name: "Home" });
  const cardsBefore = untouched.container.querySelectorAll(".task-row").length;
  untouched.unmount();
  await arrangeView(homePlace, arrangement({ filter: "sheets" }));
  const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
  expect(screen.queryByText("No tasks match this filter.")).toBeNull();
  const body = container.querySelector(".list-body")?.textContent ?? "";
  expect(body).toContain("Do laundry");
  expect(body).not.toContain("Buy groceries");
  pick("Filter");
  expect(document.body.querySelector(".filter-count")?.textContent).toBe(`1 of ${cardsBefore} tasks match`);
});

it("a filter the backend turns down isn't saved, and the page says why", async () => {
  const check = vi.spyOn(mockHandlers, "check_filter").mockRejectedValue("No good.");
  try {
    const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
    pick("Filter");
    fireEvent.change(await screen.findByLabelText("Query"), { target: { value: "p1" } });
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(container.querySelector(".arrange-save-problem")?.textContent).toContain("No good."),
    );
    expect(await invoke("list_arrangements", {})).toEqual([]);
    await waitFor(() => expect(isSet("Filter")).toBe(false));
  } finally {
    check.mockRestore();
  }
});

it("a failed save says so on the page", async () => {
  const real = mockHandlers.dispatch;
  const spy = vi.spyOn(mockHandlers, "dispatch").mockImplementation(async (args) => {
    if (args.cmd.action.type === "view_arrange") throw "disk full";
    return real(args);
  });
  try {
    const { container } = await show({ kind: "project", id: "p-home", name: "Home" });
    pick("Sort");
    fireEvent.click(await screen.findByText("Add order"));
    fireEvent.click(screen.getByRole("button", { name: "Priority" }));
    await waitFor(() =>
      expect(container.querySelector(".arrange-save-problem")?.textContent).toContain("disk full"),
    );
  } finally {
    spy.mockRestore();
  }
});

it("a label page's rename refuses a name with spaces and keeps the field", async () => {
  await show({ kind: "label", name: "errand" });
  fireEvent.click(screen.getByRole("button", { name: "Label options" }));
  fireEvent.click(screen.getByText("Edit"));
  const field = screen.getByRole("textbox", { name: "Name" });
  fireEvent.change(field, { target: { value: "to do" } });
  fireEvent.submit(field);
  expect(screen.getByText("A label is one word, without spaces.")).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Name" })).toBeTruthy();
});
