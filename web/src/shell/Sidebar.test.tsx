import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { App } from "../app/App";
import { sidebarCounts } from "../core";
import { ROW_PRESS } from "../gestures/long-press";
import { addLabel, arrangeView } from "../ipc/actions";
import { invoke } from "../ipc/invoke";
import { stubMedia } from "../test/media";
import { rejectFilterCheck } from "../test/rejectCheck";
import { loadCoreForTests } from "../test/wasm";

vi.mock("../core", async (original) => {
  const actual = await original<typeof import("../core")>();
  return { ...actual, sidebarCounts: vi.fn(actual.sidebarCounts) };
});

beforeAll(() => {
  loadCoreForTests();
});

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset["theme"];
});

const sidebar = () => document.querySelector(".sidebar") as HTMLElement;
const title = () => document.querySelector(".view-title")?.textContent;
const active = () => sidebar().querySelector(".nav-item.active")?.textContent?.trim();

async function start() {
  const r = render(<App />);
  await screen.findByText("Do laundry");
  return r;
}

it("the brand row has the logo first and the theme and settings buttons last", async () => {
  await start();
  const kids = [...(sidebar().querySelector(".brand") as HTMLElement).children].map((c) => c.className);
  expect(kids[0]).toContain("brand-mark");
  expect(kids.slice(-2).map((c) => c.split(" ")[1])).toEqual(["theme-toggle", "settings-btn"]);
  expect(sidebar().querySelector(".brand")?.textContent).toBe("Keel");
  expect(kids[1]).toContain("brand-name");
});

it("the drawer has no search field on a phone; the header's button is the way in", async () => {
  await start();
  expect(sidebar().querySelector(".sidebar-search-input")).toBeNull();
  expect(sidebar().querySelector(".sidebar-search")).toBeNull();
});

it("on desktop a search field sits under the brand row", async () => {
  stubMedia({ wide: true });
  await start();
  const field = sidebar().querySelector(".sidebar-search-input") as HTMLInputElement;
  const brand = sidebar().querySelector(".brand") as HTMLElement;
  expect(brand.nextElementSibling?.contains(field)).toBe(true);
  expect(within(sidebar()).queryByText("Search", { selector: ".nav-item" })).toBeNull();
  vi.unstubAllGlobals();
});

it("on desktop the field types the search, and results fill the main area", async () => {
  stubMedia({ wide: true });
  await start();
  const field = sidebar().querySelector(".sidebar-search-input") as HTMLInputElement;
  expect(field.readOnly).toBe(false);
  fireEvent.focus(field);
  await waitFor(() => expect(title()).toBe("Search"));
  expect(document.querySelector(".search-input")).toBeNull();
  fireEvent.change(field, { target: { value: "laundry" } });
  await waitFor(() =>
    expect(document.querySelector(".list-body > .view-sub")?.textContent).toBe("2 results for laundry"),
  );
  expect(document.querySelector("main.main .task-card .task-row")).not.toBeNull();
  vi.unstubAllGlobals();
});

it("/ focuses the search on desktop", async () => {
  stubMedia({ wide: true });
  await start();
  fireEvent.keyDown(document, { key: "/" });
  await waitFor(() => expect(title()).toBe("Search"));
  await waitFor(() => expect(document.activeElement?.className).toBe("sidebar-search-input"));
  vi.unstubAllGlobals();
});

it("the fixed views, projects, labels and filters each sit in a card", async () => {
  await start();
  const cards = [...sidebar().querySelectorAll(".nav-card")];
  expect(cards.length).toBeGreaterThanOrEqual(4);
  expect(cards[0]?.textContent).toContain("Inbox");
  expect(cards[0]?.textContent).toContain("Upcoming");
  expect([...sidebar().querySelectorAll(".section-head")].map((h) => h.textContent)).toEqual([
    "My Projects",
    "Labels",
    "Filters",
  ]);
});

// keel-core's own tests cover the rule; here each number is the page's own card count.
const navRow = (name: string) => within(sidebar()).getByText(name).closest(".nav-item") as HTMLElement;
const number = (name: string) => navRow(name).querySelector(".count")?.textContent ?? "0";
const drawnCards = () => String(document.querySelectorAll(".main .task-card").length);

async function open(name: string) {
  fireEvent.click(navRow(name));
  await waitFor(() => expect(title()).toBe(name));
}

it("each row's number is how many cards its page draws", async () => {
  await start();
  for (const name of ["Today", "Upcoming", "Inbox", "Home", "Trip"]) {
    await open(name);
    await waitFor(() => expect(drawnCards()).toBe(number(name)));
  }
  expect(number("Today")).not.toBe("0");
});

it("a page's saved filter changes its number", async () => {
  await arrangeView({ kind: "today" }, { filter: "p1", groups: [], order: [] });
  await start();
  await open("Today");
  await waitFor(() => expect(drawnCards()).toBe("1"));
  expect(number("Today")).toBe("1");
});

it("a project headed by label counts its cards under each heading", async () => {
  await arrangeView({ kind: "project", id: "p-home" }, { filter: "", groups: ["label"], order: [] });
  await start();
  await open("Home");
  await waitFor(() => expect(document.querySelector(".arrange-sub, .section-title")).not.toBeNull());
  expect(number("Home")).toBe(drawnCards());
});

it("with sub-tasks shown, a filtered page counts each listed task", async () => {
  localStorage.setItem("show-subtasks", "1");
  await arrangeView({ kind: "today" }, { filter: "@errand", groups: [], order: [] });
  await start();
  await open("Today");
  await waitFor(() => expect(document.querySelectorAll(".main .task-row").length).toBe(2));
  expect(number("Today")).toBe("2");
});

it("typing a desktop search doesn't count the sidebar's tasks again", async () => {
  stubMedia({ wide: true });
  await start();
  const field = sidebar().querySelector(".sidebar-search-input") as HTMLInputElement;
  fireEvent.focus(field);
  await waitFor(() => expect(title()).toBe("Search"));
  await act(async () => {});
  const before = vi.mocked(sidebarCounts).mock.calls.length;
  fireEvent.change(field, { target: { value: "l" } });
  fireEvent.change(field, { target: { value: "la" } });
  expect(vi.mocked(sidebarCounts).mock.calls.length).toBe(before);
  vi.unstubAllGlobals();
});

it("a project's icon is a bold Phosphor icon, not a typed #", async () => {
  await start();
  const icon = within(sidebar()).getByText("Home").closest(".nav-item")?.querySelector(".nav-icon");
  expect(icon?.textContent).toBe("");
  expect(icon?.querySelector("svg")).not.toBeNull();
});

it("labels show tags in their color", async () => {
  await start();
  const row = within(sidebar()).getByText("errand").closest(".nav-item") as HTMLElement;
  const tag = row.querySelector<HTMLElement>(".nav-icon.label [style]");
  expect(tag?.style.color).toMatch(/^var\(--label-/);
  expect(tag?.querySelector("svg")).not.toBeNull();
});

it("a label with no color has a plain tag, like the other nav icons", async () => {
  await addLabel("plain");
  await start();
  const row = within(sidebar()).getByText("plain").closest(".nav-item") as HTMLElement;
  const tag = row.querySelector<HTMLElement>(".nav-icon.label .nav-tag");
  expect(tag?.style.color).toBe("");
});

it("nav rows switch the view and mark it active", async () => {
  await start();
  fireEvent.click(within(sidebar()).getByText("Upcoming"));
  await waitFor(() => expect(title()).toBe("Upcoming"));
  expect(active()).toContain("Upcoming");
  fireEvent.click(within(sidebar()).getByText("Home"));
  await waitFor(() => expect(title()).toBe("Home"));
  expect(active()).toContain("Home");
});

it("adding a project: + focuses the field, Enter adds it, + again closes", async () => {
  await start();
  fireEvent.click(screen.getByTitle("Add project"));
  const input = screen.getByPlaceholderText("Project name, then Enter");
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: "Garden" } });
  fireEvent.submit(input);
  await waitFor(() => expect(within(sidebar()).getByText("Garden")).toBeTruthy());
  expect(screen.queryByPlaceholderText("Project name, then Enter")).toBeNull();
  fireEvent.click(screen.getByTitle("Add label"));
  const label = screen.getByPlaceholderText("Label name, then Enter");
  expect(document.activeElement).toBe(label);
  fireEvent.click(screen.getByTitle("Add label"));
  expect(screen.queryByPlaceholderText("Label name, then Enter")).toBeNull();
});

/** Opens the row's menu, as a long press does, and picks from it. */
function pickFromMenu(row: HTMLElement, item: string) {
  fireEvent(row, new Event(ROW_PRESS));
  fireEvent.click(within(document.querySelector(".row-menu") as HTMLElement).getByText(item));
}

it("renaming a project keeps its open view's title in sync", async () => {
  await start();
  fireEvent.click(within(sidebar()).getByText("Home"));
  await waitFor(() => expect(title()).toBe("Home"));
  const row = within(sidebar()).getByText("Home").closest(".nav-item") as HTMLElement;
  pickFromMenu(row, "Edit");
  const input = sidebar().querySelector<HTMLInputElement>(".project-form input");
  expect(document.activeElement).toBe(input);
  expect(input?.value).toBe("Home");
  fireEvent.change(input as HTMLInputElement, { target: { value: "House" } });
  fireEvent.submit(input as HTMLInputElement);
  await waitFor(() => expect(title()).toBe("House"));
  expect(within(sidebar()).getByText("House")).toBeTruthy();
});

it("deleting a project asks first, then goes to the Inbox", async () => {
  await start();
  fireEvent.click(within(sidebar()).getByText("Home"));
  await waitFor(() => expect(title()).toBe("Home"));
  const row = within(sidebar()).getByText("Home").closest(".nav-item") as HTMLElement;
  pickFromMenu(row, "Delete");
  expect(document.querySelector(".row-menu .confirm-text")?.textContent).toBe(
    "Delete “Home” and all its tasks?",
  );
  fireEvent.click(within(document.querySelector(".row-menu") as HTMLElement).getByText("Delete"));
  await waitFor(() => expect(title()).toBe("Inbox"));
  expect(within(sidebar()).queryByText("Home")).toBeNull();
});

it("a label's delete warning and rename", async () => {
  await start();
  const row = within(sidebar()).getByText("errand").closest(".nav-item") as HTMLElement;
  pickFromMenu(row, "Delete");
  expect(document.querySelector(".row-menu .confirm-text")?.textContent).toBe(
    "Delete label “errand”? It’s removed from its tasks.",
  );
  fireEvent.click(within(document.querySelector(".row-menu") as HTMLElement).getByText("Cancel"));
  const again = within(sidebar()).getByText("errand").closest(".nav-item") as HTMLElement;
  pickFromMenu(again, "Edit");
  const input = sidebar().querySelector<HTMLInputElement>(".project-form input") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "chores" } });
  fireEvent.submit(input);
  await waitFor(() => expect(within(sidebar()).getByText("chores")).toBeTruthy());
});

it("a new filter: Save waits for a valid query, then opens the filter", async () => {
  await start();
  fireEvent.click(screen.getByTitle("Add filter"));
  const name = screen.getByPlaceholderText("Filter name");
  expect(document.activeElement).toBe(name);
  const query = screen.getByPlaceholderText("Query, e.g. today & p1");
  const save = screen.getByText("Add filter") as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.change(name, { target: { value: "Urgent" } });
  fireEvent.change(query, { target: { value: "p1 &" } });
  await waitFor(() =>
    expect(sidebar().querySelector(".filter-problem")?.textContent).toBe("Expected a filter term"),
  );
  expect(save.disabled).toBe(true);
  fireEvent.change(query, { target: { value: "p1" } });
  await waitFor(() => expect(save.disabled).toBe(false));
  expect(sidebar().querySelector(".filter-hint")).not.toBeNull();
  fireEvent.submit(query);
  await waitFor(() => expect(title()).toBe("Urgent"));
  expect(document.querySelector(".view-sub")?.textContent).toBe("p1");
});

it("editing and deleting a filter", async () => {
  await start();
  const row = within(sidebar()).getByText("Important").closest(".nav-item") as HTMLElement;
  pickFromMenu(row, "Edit");
  const name = screen.getByPlaceholderText("Filter name") as HTMLInputElement;
  expect(name.value).toBe("Important");
  fireEvent.change(name, { target: { value: "Top" } });
  await waitFor(() => expect((screen.getByText("Save") as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(within(sidebar()).getByText("Top")).toBeTruthy());
  const top = within(sidebar()).getByText("Top").closest(".nav-item") as HTMLElement;
  pickFromMenu(top, "Delete");
  expect(document.querySelector(".row-menu .confirm-text")?.textContent).toBe(
    "Delete filter “Top”? Your tasks aren’t affected.",
  );
  fireEvent.click(within(document.querySelector(".row-menu") as HTMLElement).getByText("Delete"));
  await waitFor(() => expect(within(sidebar()).queryByText("Top")).toBeNull());
  expect((await invoke("list_filters", {})).map((f) => f.name)).not.toContain("Top");
});

it("the theme button cycles and sets data-theme", async () => {
  await start();
  const button = sidebar().querySelector(".theme-toggle") as HTMLButtonElement;
  expect(button.title).toBe("Theme: System (click for Light)");
  fireEvent.click(button);
  expect(document.documentElement.dataset["theme"]).toBe("light");
  expect(button.title).toBe("Theme: Light (click for Dark)");
  fireEvent.click(button);
  expect(document.documentElement.dataset["theme"]).toBe("dark");
  fireEvent.click(button);
  expect(document.documentElement.dataset["theme"]).toBeUndefined();
});

it("quick theme clicks each step from the latest theme", async () => {
  await start();
  const button = sidebar().querySelector(".theme-toggle") as HTMLButtonElement;
  act(() => {
    button.click();
    button.click();
  });
  expect(document.documentElement.dataset["theme"]).toBe("dark");
});

it("picking a view in the drawer closes it once the view has loaded", async () => {
  const { container } = await start();
  fireEvent.click(screen.getByTitle("Open menu"));
  expect(container.querySelector(".app")?.className).toBe("app drawer-open");
  fireEvent.click(within(sidebar()).getByText("Inbox"));
  await waitFor(() => expect(title()).toBe("Inbox"));
  await waitFor(() => expect(container.querySelector(".app")?.className).toBe("app"));
});

it("the gear opens Settings and Back closes it (the phone's one way out)", async () => {
  await start();
  expect(document.querySelector(".modal")).toBeNull();
  fireEvent.click(sidebar().querySelector(".settings-btn") as HTMLElement);
  await screen.findByText("Task reminders");
  expect(document.querySelector(".modal-title")?.textContent).toBe("Settings");
  fireEvent.click(
    within(document.querySelector(".modal-head") as HTMLElement).getByRole("button", { name: "Back" }),
  );
  expect(document.querySelector(".modal")).toBeNull();
});

it("Settings is drawn outside the drawer, so a drawer that scrolls never clips it", async () => {
  // iOS WebKit clips a fixed element to a scrolling ancestor once that ancestor
  // overflows: at the largest text sizes the drawer does, and Settings showed
  // only as wide as the drawer.
  await start();
  fireEvent.click(sidebar().querySelector(".settings-btn") as HTMLElement);
  await screen.findByText("Task reminders");
  expect(document.querySelector(".modal-scrim")?.closest(".sidebar")).toBeNull();
});

it("a mark picked in Settings is the one rows complete with", async () => {
  await start();
  fireEvent.click(sidebar().querySelector(".settings-btn") as HTMLElement);
  await screen.findByText("Task reminders");
  fireEvent.click(screen.getByTitle("Pine"));
  fireEvent.click(
    within(document.querySelector(".modal-head") as HTMLElement).getByRole("button", { name: "Back" }),
  );
  const row = screen.getByText("Do laundry").closest(".task-row") as HTMLElement;
  // The pine's viewBox, as DoneMark draws it in the circle.
  expect(row.querySelector(".check svg.done-mark")?.getAttribute("viewBox")).toBe("20 12 24 22");
});

it.each([
  ["Add project", "Project name, then Enter"],
  ["Add label", "Label name, then Enter"],
  ["Add filter", "Filter name"],
])("%s closes when you click outside it", async (add, placeholder) => {
  await start();
  fireEvent.click(screen.getByTitle(add));
  const field = screen.getByPlaceholderText(placeholder);
  fireEvent.click(field);
  expect(screen.getByPlaceholderText(placeholder)).toBeTruthy();
  fireEvent.click(document.body);
  expect(screen.queryByPlaceholderText(placeholder)).toBeNull();
});

it("a click on a row closes the add form and still opens the row", async () => {
  await start();
  fireEvent.click(screen.getByTitle("Add project"));
  fireEvent.click(within(sidebar()).getByText("Home"));
  expect(screen.queryByPlaceholderText("Project name, then Enter")).toBeNull();
  await waitFor(() => expect(title()).toBe("Home"));
});

it("another section's plus swaps the open add form", async () => {
  await start();
  fireEvent.click(screen.getByTitle("Add project"));
  fireEvent.click(screen.getByTitle("Add label"));
  expect(screen.queryByPlaceholderText("Project name, then Enter")).toBeNull();
  expect(document.activeElement).toBe(screen.getByPlaceholderText("Label name, then Enter"));
});

it("a drag that starts in the field and ends outside keeps the form open", async () => {
  await start();
  fireEvent.click(screen.getByTitle("Add project"));
  fireEvent.pointerDown(screen.getByPlaceholderText("Project name, then Enter"));
  fireEvent.click(document.body);
  expect(screen.getByPlaceholderText("Project name, then Enter")).toBeTruthy();
});

it("renaming closes unchanged when you click outside it", async () => {
  await start();
  const row = within(sidebar()).getByText("Home").closest(".nav-item") as HTMLElement;
  pickFromMenu(row, "Edit");
  const input = sidebar().querySelector<HTMLInputElement>(".project-form input") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "House" } });
  fireEvent.click(document.body);
  expect(sidebar().querySelector(".project-form")).toBeNull();
  expect(within(sidebar()).getByText("Home")).toBeTruthy();
});

it("editing a filter closes when you click outside it", async () => {
  await start();
  const row = within(sidebar()).getByText("Important").closest(".nav-item") as HTMLElement;
  pickFromMenu(row, "Edit");
  expect(sidebar().querySelector(".filter-form")).toBeTruthy();
  fireEvent.click(document.body);
  expect(sidebar().querySelector(".filter-form")).toBeNull();
});

it.each([
  ["project", "Home"],
  ["label", "errand"],
  ["filter", "Important"],
])("a long press on a %s offers Edit and Delete, and closes on a click outside", async (_kind, name) => {
  await start();
  const row = within(sidebar()).getByText(name).closest(".nav-item") as HTMLElement;
  expect(within(row).queryByTitle("More")).toBeNull();
  fireEvent(row, new Event(ROW_PRESS));
  const menu = document.querySelector(".row-menu") as HTMLElement;
  expect(within(menu).getByText("Edit")).toBeTruthy();
  expect(within(menu).getByText("Delete").closest(".menu-item")?.classList.contains("danger")).toBe(true);
  fireEvent.click(document.body);
  expect(document.querySelector(".row-menu")).toBeNull();
});

it("a row stays lifted while its menu is open, so it's clear what the menu is for", async () => {
  await start();
  const row = within(sidebar()).getByText("Home").closest(".nav-item") as HTMLElement;
  expect(row.hasAttribute("data-lifted")).toBe(false);
  fireEvent(row, new Event(ROW_PRESS));
  expect(row.hasAttribute("data-lifted")).toBe(true);
  fireEvent.click(document.body);
  expect(row.hasAttribute("data-lifted")).toBe(false);
});

it("another row's long press swaps the open menu", async () => {
  await start();
  const home = within(sidebar()).getByText("Home").closest(".nav-item") as HTMLElement;
  const errand = within(sidebar()).getByText("errand").closest(".nav-item") as HTMLElement;
  fireEvent(home, new Event(ROW_PRESS));
  fireEvent.touchStart(errand);
  fireEvent(errand, new Event(ROW_PRESS));
  expect(document.querySelectorAll(".row-menu")).toHaveLength(1);
});

it("the delete confirm closes on a click outside, leaving the row", async () => {
  await start();
  const row = within(sidebar()).getByText("Home").closest(".nav-item") as HTMLElement;
  pickFromMenu(row, "Delete");
  expect(document.querySelector(".row-menu .confirm-text")).toBeTruthy();
  fireEvent.click(document.body);
  expect(document.querySelector(".row-menu")).toBeNull();
  expect(within(sidebar()).getByText("Home")).toBeTruthy();
});

it("a touch outside closes a row's menu, so a swipe can't leave it behind", async () => {
  await start();
  const row = within(sidebar()).getByText("Home").closest(".nav-item") as HTMLElement;
  fireEvent(row, new Event(ROW_PRESS));
  fireEvent.touchStart(document.body);
  expect(document.querySelector(".row-menu")).toBeNull();
});

it.each([
  ["project", "Home", "House"],
  ["label", "errand", "chores"],
])("a %s row goes straight to its new name", async (_kind, from, to) => {
  await start();
  const row = within(sidebar()).getByText(from).closest(".nav-item") as HTMLElement;
  pickFromMenu(row, "Edit");
  const input = sidebar().querySelector<HTMLInputElement>(".project-form input") as HTMLInputElement;
  fireEvent.change(input, { target: { value: to } });
  fireEvent.submit(input);
  expect(within(sidebar()).getByText(to)).toBeTruthy();
  expect(within(sidebar()).queryByText(from)).toBeNull();
});

it("a filter row goes straight to its new name", async () => {
  await start();
  const row = within(sidebar()).getByText("Important").closest(".nav-item") as HTMLElement;
  pickFromMenu(row, "Edit");
  fireEvent.change(screen.getByPlaceholderText("Filter name"), { target: { value: "Top" } });
  const save = screen.getByText("Save") as HTMLButtonElement;
  await waitFor(() => expect(save.disabled).toBe(false));
  fireEvent.click(save);
  await waitFor(() => expect(within(sidebar()).getByText("Top")).toBeTruthy());
  expect(within(sidebar()).queryByText("Important")).toBeNull();
});

async function openFilterForm() {
  await start();
  fireEvent.click(screen.getByTitle("Add filter"));
  return screen.getByPlaceholderText("Query, e.g. today & p1") as HTMLTextAreaElement;
}

it("an unknown project in a filter shows red, says so and offers the fix", async () => {
  const query = await openFilterForm();
  fireEvent.change(screen.getByPlaceholderText("Filter name"), { target: { value: "Ink" } });
  fireEvent.change(query, { target: { value: "printer ink & today & #hom" } });
  const save = screen.getByText("Add filter") as HTMLButtonElement;
  await waitFor(() => expect(sidebar().querySelector("mark.hl-unknown")?.textContent).toBe("#hom"));
  expect(sidebar().querySelector(".filter-problem")?.textContent).toContain("No project named “hom”.");
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByText("Use #Home"));
  expect(query.value).toBe("printer ink & today & #Home");
  await waitFor(() => expect(save.disabled).toBe(false));
});

it("the filter field's problem is announced and tied to the field", async () => {
  const query = await openFilterForm();
  expect(screen.getByLabelText("Query")).toBe(query);
  expect(query.getAttribute("aria-invalid")).toBeNull();
  expect(query.getAttribute("aria-describedby")).toBeNull();
  // The live region is there before any problem, so the first one is read.
  const live = sidebar().querySelector("[aria-live]") as HTMLElement;
  expect(live).not.toBeNull();
  expect(live.getAttribute("aria-live")).toBe("polite");
  expect(live.getAttribute("aria-atomic")).toBe("true");
  expect(live.textContent).toBe("");
  const hint = sidebar().querySelector(".filter-hint") as HTMLElement;
  expect(hint).not.toBeNull();
  expect(live.contains(hint)).toBe(false);
  fireEvent.change(query, { target: { value: "today & #hom" } });
  await waitFor(() => expect(sidebar().querySelector(".filter-problem")).not.toBeNull());
  const line = sidebar().querySelector(".filter-problem") as HTMLElement;
  expect(sidebar().querySelector("[aria-live]")).toBe(live);
  expect(live.contains(line)).toBe(true);
  expect(live.textContent).toContain("No project named “hom”.");
  expect(query.getAttribute("aria-invalid")).toBe("true");
  expect(line.id).not.toBe("");
  expect(query.getAttribute("aria-describedby")).toBe(line.id);
  fireEvent.change(query, { target: { value: "today" } });
  await waitFor(() => expect(query.getAttribute("aria-invalid")).toBeNull());
  // Cleared: the region empties and the hint comes back, outside it.
  expect(sidebar().querySelector("[aria-live]")).toBe(live);
  expect(live.textContent).toBe("");
  const back = sidebar().querySelector(".filter-hint") as HTMLElement;
  expect(back).not.toBeNull();
  expect(live.contains(back)).toBe(false);
  expect(query.getAttribute("aria-describedby")).toBeNull();
});

it("backspace after a highlighted term in a filter turns it into quoted text", async () => {
  const query = await openFilterForm();
  fireEvent.change(query, { target: { value: "call mom tomorrow" } });
  query.setSelectionRange(17, 17);
  fireEvent.keyDown(query, { key: "Backspace" });
  expect(query.value).toBe('call mom "tomorrow"');
  expect(sidebar().querySelector("mark")).toBeNull();
});

it("a date in a filter is highlighted as on the card", async () => {
  const query = await openFilterForm();
  fireEvent.change(query, { target: { value: "today" } });
  const mark = sidebar().querySelector("mark.hl") as HTMLElement;
  expect(mark.textContent).toBe("today");
  expect(mark.className).toContain("hl-due-today");
});

it("a filter the backend rejects on save shows its message and stays open, unsaved", async () => {
  const sent = await rejectFilterCheck("Invalid filter: boom");
  try {
    const query = await openFilterForm();
    fireEvent.change(screen.getByPlaceholderText("Filter name"), { target: { value: "Urgent" } });
    fireEvent.change(query, { target: { value: "p1" } });
    const save = screen.getByText("Add filter") as HTMLButtonElement;
    await waitFor(() => expect(save.disabled).toBe(false));
    fireEvent.click(save);
    await waitFor(() =>
      expect(sidebar().querySelector(".filter-problem")?.textContent).toBe("Invalid filter: boom"),
    );
    expect(sidebar().querySelector(".filter-form")).not.toBeNull();
    expect(query.value).toBe("p1");
    expect(sent).not.toContain("filter_add");
  } finally {
    delete window.__TAURI__;
  }
});

it("a second save while the first is still being checked adds one filter", async () => {
  const sent = await rejectFilterCheck(null);
  try {
    const query = await openFilterForm();
    fireEvent.change(screen.getByPlaceholderText("Filter name"), { target: { value: "Urgent" } });
    fireEvent.change(query, { target: { value: "p1" } });
    const save = screen.getByText("Add filter") as HTMLButtonElement;
    await waitFor(() => expect(save.disabled).toBe(false));
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(sent).toContain("filter_add"));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(sent.filter((t) => t === "filter_add")).toHaveLength(1);
  } finally {
    delete window.__TAURI__;
  }
});
