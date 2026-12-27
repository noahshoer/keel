import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { mockHandlers, mockPageScrollHeld } from "../ipc/mock";
import { stubMediaLive } from "../test/media";
import { rejectFilterCheck } from "../test/rejectCheck";
import { setWidth, touch } from "../test/touch";
import { loadCoreForTests } from "../test/wasm";
import { App } from "./App";

beforeAll(() => {
  loadCoreForTests();
});

it("renders the sidebar and Today in the main pane", async () => {
  const { container } = render(<App />);
  expect(await screen.findByText("Do laundry")).toBeTruthy();
  expect(container.querySelector(".app > .sidebar")).not.toBeNull();
  expect(container.querySelector(".app > main.main > .content .view-title")?.textContent).toBe("Today");
  // The sidebar lists the user's projects (not the inbox) and Today's count.
  expect(container.querySelector(".sidebar")?.textContent).toContain("Home");
  // The count comes from every task's date (the mock's Today list is hand-picked).
  expect(Number(container.querySelector(".sidebar .nav-item.active .count")?.textContent)).toBeGreaterThan(0);
});

describe("the phone layout's tab bar (HIG step 14)", () => {
  const phone = () => {
    setWidth(390);
    return stubMediaLive({ wide: false });
  };
  const done = () => {
    vi.unstubAllGlobals();
    setWidth(1024);
  };
  const titleOf = (c: HTMLElement) => c.querySelector(".view-title")?.textContent;
  const tab = (name: string) =>
    within(screen.getByRole("navigation", { name: "Tabs" })).getByRole("button", { name });

  it("replaces the sidebar and its menu button; Browse lists the places, with Settings a gear in its header", async () => {
    phone();
    try {
      const { container } = render(<App />);
      await screen.findByText("Do laundry");
      expect(container.querySelector(".app > .sidebar")).toBeNull();
      expect(screen.queryByTitle("Open menu")).toBeNull();
      expect(container.querySelector(".view-head .search-btn")).toBeNull();
      expect(tab("Today").getAttribute("aria-current")).toBe("page");
      fireEvent.click(tab("Browse"));
      await waitFor(() => expect(titleOf(container)).toBe("Browse"));
      const browse = container.querySelector(".main .sidebar.browse") as HTMLElement;
      expect(browse.textContent).toContain("Home");
      expect(browse.querySelector(".brand")).toBeNull();
      expect(within(browse).queryByText("Upcoming")).toBeNull();
      expect(within(browse).queryByRole("button", { name: "Settings" })).toBeNull();
      const gear = within(container.querySelector(".view-head") as HTMLElement).getByRole("button", {
        name: "Settings",
      });
      expect(gear.textContent).toBe("");
      fireEvent.click(gear);
      await screen.findByText("Task reminders");
      fireEvent.click(document.querySelector(".modal-head .back-btn") as HTMLElement);
      await waitFor(() => expect(document.querySelector(".modal")).toBeNull());
      expect(container.querySelector(".fab")).toBeNull();
      fireEvent.click(tab("Today"));
      await waitFor(() => expect(titleOf(container)).toBe("Today"));
      expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
    } finally {
      done();
    }
  });

  it("a page opened from Browse has Back; Browse remembers it; tapping Browse again goes to its root", async () => {
    phone();
    try {
      const { container } = render(<App />);
      await screen.findByText("Do laundry");
      fireEvent.click(tab("Browse"));
      await waitFor(() => expect(titleOf(container)).toBe("Browse"));
      fireEvent.click(within(container.querySelector(".sidebar.browse") as HTMLElement).getByText("Home"));
      await waitFor(() => expect(titleOf(container)).toBe("Home"));
      expect(tab("Browse").getAttribute("aria-current")).toBe("page");
      fireEvent.click(tab("Inbox"));
      await waitFor(() => expect(titleOf(container)).toBe("Inbox"));
      // (a still copy of the page left behind may linger in jsdom: only the live header counts)
      expect(container.querySelector("main.main .view-head .back-btn")).toBeNull();
      fireEvent.click(tab("Browse"));
      await waitFor(() => expect(titleOf(container)).toBe("Home"));
      fireEvent.click(container.querySelector("main.main .view-head .back-btn") as HTMLElement);
      await waitFor(() => expect(titleOf(container)).toBe("Browse"));
      fireEvent.click(within(container.querySelector(".sidebar.browse") as HTMLElement).getByText("Home"));
      await waitFor(() => expect(titleOf(container)).toBe("Home"));
      fireEvent.click(tab("Browse"));
      await waitFor(() => expect(titleOf(container)).toBe("Browse"));
    } finally {
      done();
    }
  });

  it("a page deleted from its own ••• is forgotten: Browse then shows its root", async () => {
    phone();
    try {
      const { container } = render(<App />);
      await screen.findByText("Do laundry");
      fireEvent.click(tab("Browse"));
      await waitFor(() => expect(titleOf(container)).toBe("Browse"));
      fireEvent.click(within(container.querySelector(".sidebar.browse") as HTMLElement).getByText("Home"));
      await waitFor(() => expect(titleOf(container)).toBe("Home"));
      fireEvent.click(container.querySelector("main.main .view-head .view-more") as HTMLElement);
      const popup = () => document.querySelector(".row-menu") as HTMLElement;
      fireEvent.click(within(popup()).getByText("Delete"));
      fireEvent.click(within(popup()).getByText("Delete"));
      await waitFor(() => expect(titleOf(container)).toBe("Inbox"));
      fireEvent.click(tab("Browse"));
      await waitFor(() => expect(titleOf(container)).toBe("Browse"));
      expect(container.querySelector(".sidebar.browse")?.textContent).not.toContain("Home");
    } finally {
      done();
    }
  });

  it("Search is its own button: no Back, the bar stays, and it keeps its query", async () => {
    phone();
    try {
      const { container } = render(<App />);
      await screen.findByText("Do laundry");
      const search = within(container.querySelector(".tab-bar") as HTMLElement).getByRole("button", {
        name: "Search",
      });
      fireEvent.click(search);
      await waitFor(() => expect(container.querySelector(".search-input")).not.toBeNull());
      expect(search.getAttribute("aria-current")).toBe("page");
      expect(container.querySelector("main.main .view-head .back-btn")).toBeNull();
      expect(titleOf(container)).toBe("Search");
      fireEvent.change(container.querySelector(".search-input") as HTMLInputElement, {
        target: { value: "laundry" },
      });
      fireEvent.click(tab("Upcoming"));
      await waitFor(() => expect(titleOf(container)).toBe("Upcoming"));
      fireEvent.click(search);
      await waitFor(() =>
        expect((container.querySelector(".search-input") as HTMLInputElement | null)?.value).toBe("laundry"),
      );
    } finally {
      done();
    }
  });

  it("widening the window on Browse shows Today with the sidebar", async () => {
    const media = phone();
    try {
      const { container } = render(<App />);
      await screen.findByText("Do laundry");
      fireEvent.click(tab("Browse"));
      await waitFor(() => expect(titleOf(container)).toBe("Browse"));
      act(() => media.setWide(true));
      await waitFor(() => expect(titleOf(container)).toBe("Today"));
      expect(container.querySelector(".tab-bar")).toBeNull();
      expect(container.querySelector(".app > .sidebar")).not.toBeNull();
    } finally {
      done();
    }
  });
});

it("a failed load shows the error", async () => {
  window.__TAURI__ = { core: { invoke: () => Promise.reject("database is locked") } };
  try {
    const { container } = render(<App />);
    await waitFor(() =>
      expect(container.querySelector(".error")?.textContent).toBe("Error: database is locked"),
    );
  } finally {
    delete window.__TAURI__;
  }
  await act(async () => {});
});

const appClass = (c: HTMLElement) => c.querySelector(".app")?.className;
const rowOf = (c: HTMLElement, id: string) =>
  c.querySelector(`.main .task[data-menu-id="${id}"]`) as HTMLElement;

it("a row's body opens the task view; the scrim closes it at desktop width", async () => {
  setWidth(1024);
  const { container } = render(<App />);
  await screen.findByText("Do laundry");
  expect(container.querySelector(".tv-sheet")).toBeNull();
  fireEvent.click(rowOf(container, "t-laundry").querySelector(".task-body") as HTMLElement);
  const sheet = container.querySelector(".app > .tv-sheet");
  expect(sheet?.querySelector(".tv-grabber")).not.toBeNull();
  const view = sheet?.querySelector('.tv-stack > .task-view[data-view-id="t-laundry"]');
  expect(view?.querySelector<HTMLTextAreaElement>(".tv-title textarea")?.value).toBe("Do laundry");
  expect(appClass(container)).toBe("app view-open");
  fireEvent.click(container.querySelector(".tv-scrim") as HTMLElement);
  await waitFor(() => expect(container.querySelector(".tv-sheet")).toBeNull());
  expect(container.querySelector(".tv-scrim")).toBeNull();
  expect(appClass(container)).toBe("app");
});

describe("the open task and the keyboard (#67)", () => {
  /** Today at desktop width with "Do laundry" (one sub-task, "Wash the sheets") opened by Enter. */
  async function openLaundry() {
    setWidth(1024);
    const { container } = render(<App />);
    await screen.findByText("Do laundry");
    const row = rowOf(container, "t-laundry").querySelector(".task-body") as HTMLElement;
    row.focus();
    fireEvent.keyDown(row, { key: "Enter" });
    return { container, row, sheet: container.querySelector(".tv-sheet") as HTMLElement };
  }
  const pressEscape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  const closed = (c: HTMLElement) => waitFor(() => expect(c.querySelector(".tv-sheet")).toBeNull());
  const view = (c: HTMLElement, id: string) =>
    c.querySelector(`.task-view:not(.tv-under)[data-view-id="${id}"]`) as HTMLElement;

  it("Enter on a row moves the focus into the view; Escape closes it and gives the row its focus back", async () => {
    const { container, row, sheet } = await openLaundry();
    expect(document.activeElement).toBe(sheet);
    pressEscape();
    await closed(container);
    expect(document.activeElement).toBe(row);
  });

  it("a click leaves the focus alone, and Escape still closes", async () => {
    setWidth(1024);
    const { container } = render(<App />);
    await screen.findByText("Do laundry");
    fireEvent.click(rowOf(container, "t-laundry").querySelector(".task-body") as HTMLElement, { detail: 1 });
    expect(container.querySelector(".tv-sheet")).not.toBeNull();
    expect(document.activeElement).toBe(document.body);
    pressEscape();
    await closed(container);
    expect(document.activeElement).toBe(document.body);
  });

  it("Escape closes one thing at a time: a menu, a picker, the sub-task editor, then the view", async () => {
    const { container, sheet } = await openLaundry();
    fireEvent.click(sheet.querySelector(".tv-more") as HTMLElement);
    pressEscape();
    expect(within(sheet).queryByRole("menu")).toBeNull();
    fireEvent.click(within(sheet).getByText("+ Deadline"));
    expect(document.querySelector(".scheduler")).not.toBeNull();
    pressEscape();
    await waitFor(() => expect(document.querySelector(".scheduler")).toBeNull());
    fireEvent.click(sheet.querySelector(".tv-add-sub") as HTMLElement);
    expect(sheet.querySelector(".tv-add-editor .editor")).not.toBeNull();
    pressEscape();
    expect(document.querySelector(".tv-add-editor .editor")).toBeNull();
    expect(container.querySelector(".tv-sheet")).toBe(sheet);
    pressEscape();
    await closed(container);
  });

  it("in a sub-task Escape goes back to the parent, and the focus follows", async () => {
    const { container, row, sheet } = await openLaundry();
    const sub = sheet.querySelector(".tv-sub-body") as HTMLElement;
    sub.focus();
    fireEvent.keyDown(sub, { key: "Enter" });
    expect(view(container, "t-sheets")).not.toBeNull();
    expect(document.activeElement).toBe(sheet);
    pressEscape();
    await waitFor(() => expect(view(container, "t-laundry")).not.toBeNull());
    expect(view(container, "t-sheets")).toBeNull();
    expect(
      (document.activeElement as HTMLElement).closest("[data-menu-id]")?.getAttribute("data-menu-id"),
    ).toBe("t-sheets");
    pressEscape();
    await closed(container);
    expect(document.activeElement).toBe(row);
  });

  it("Escape in the title saves what was typed", async () => {
    const { container, sheet } = await openLaundry();
    const title = sheet.querySelector(".tv-title textarea") as HTMLTextAreaElement;
    title.focus();
    fireEvent.change(title, { target: { value: "Do the laundry" } });
    pressEscape();
    await closed(container);
    await screen.findByText("Do the laundry");
    // As the other tests expect it.
    fireEvent.click(rowOf(container, "t-laundry").querySelector(".task-body") as HTMLElement);
    const again = container.querySelector(".tv-title textarea") as HTMLTextAreaElement;
    fireEvent.change(again, { target: { value: "Do laundry" } });
    fireEvent.click(container.querySelector(".tv-scrim") as HTMLElement);
    await screen.findByText("Do laundry");
  });

  it("Escape in the sidebar's search clears the search and leaves the view open", async () => {
    stubMediaLive({ wide: true });
    try {
      const { container, sheet } = await openLaundry();
      const search = container.querySelector(".sidebar-search-input") as HTMLInputElement;
      act(() => search.focus());
      fireEvent.change(search, { target: { value: "trip" } });
      pressEscape();
      expect(search.value).toBe("");
      expect(container.querySelector(".tv-sheet")).toBe(sheet);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

it("the page under the task view holds still while it's open", async () => {
  // iOS: WebKit scrolls the page to reveal a field focused in the sheet;
  // Swift holds it (keel-ios PageScroll) while the view is open.
  setWidth(1024);
  const { container } = render(<App />);
  await screen.findByText("Do laundry");
  expect(mockPageScrollHeld()).toBe(false);
  fireEvent.click(rowOf(container, "t-laundry").querySelector(".task-body") as HTMLElement);
  await waitFor(() => expect(mockPageScrollHeld()).toBe(true));
  fireEvent.click(container.querySelector(".tv-scrim") as HTMLElement);
  await waitFor(() => expect(mockPageScrollHeld()).toBe(false));
});

it("deleting the open task from its row closes the sheet after the reload", async () => {
  setWidth(1024);
  const { container } = render(<App />);
  await screen.findByText("Do laundry");
  fireEvent.click(rowOf(container, "t-laundry").querySelector(".task-body") as HTMLElement);
  expect(container.querySelector(".tv-sheet")).not.toBeNull();
  fireEvent.click(rowOf(container, "t-laundry").querySelector('[title="Delete task"]') as HTMLElement);
  await waitFor(() => expect(container.querySelector(".tv-sheet")).toBeNull());
  expect(appClass(container)).toBe("app");
});

it("deleting a sub-task from its ••• makes the parent active in the same sheet", async () => {
  setWidth(1024);
  const { container } = render(<App />);
  await screen.findByText("Do laundry");
  fireEvent.click(rowOf(container, "t-laundry").querySelector(".task-body") as HTMLElement);
  const sheet = container.querySelector(".tv-sheet");
  const parentView = sheet?.querySelector('.task-view[data-view-id="t-laundry"]');
  fireEvent.click(parentView?.querySelector(".tv-sub .tv-sub-body") as HTMLElement);
  const child = () => container.querySelector('.task-view[data-view-id="t-sheets"]');
  expect(child()?.className).toContain("task-view");
  // Every class the app takes from here on: the view stays open throughout.
  const app = container.querySelector(".app") as HTMLElement;
  const classes: string[] = [];
  const watch = new MutationObserver(() => classes.push(app.className));
  watch.observe(app, { attributes: true, attributeFilter: ["class"] });
  fireEvent.click(child()?.querySelector(".tv-more") as HTMLElement);
  fireEvent.click(within(child() as HTMLElement).getByText("Delete task"));
  await waitFor(() => expect(child()).toBeNull());
  watch.disconnect();
  expect(container.querySelector(".tv-sheet")).toBe(sheet);
  expect(container.querySelector(".tv-stack > .task-view")).toBe(parentView);
  expect(container.querySelector(".tv-under")).toBeNull();
  expect(classes.every((c) => c.includes("view-open"))).toBe(true);
});

describe("swipes on the phone layout", () => {
  const flick = (main: HTMLElement, from: number, to: number, at: number) =>
    act(() => {
      touch("touchstart", main, from, 300, at);
      touch("touchmove", main, from + Math.sign(to - from) * 20, 302, at + 10);
      touch("touchmove", main, to, 304, at + 40);
      touch("touchend", main, to, 304, at + 50);
    });
  const title = (c: HTMLElement) => c.querySelector(".view-title")?.textContent;

  it("Back's still copy shows the page being left as it was: its back button, its title", async () => {
    setWidth(390);
    stubMediaLive({ wide: false });
    try {
      const { container } = render(<App />);
      await screen.findByText("Do laundry");
      const tabs = screen.getByRole("navigation", { name: "Tabs" });
      fireEvent.click(within(tabs).getByRole("button", { name: "Browse" }));
      await waitFor(() => expect(title(container)).toBe("Browse"));
      fireEvent.click(within(container.querySelector(".sidebar.browse") as HTMLElement).getByText("Home"));
      await waitFor(() => expect(title(container)).toBe("Home"));
      fireEvent.click(container.querySelector("main.main .back-btn") as HTMLElement);
      const copy = document.querySelector(".view-ghost");
      expect(copy).not.toBeNull();
      expect(copy?.querySelector(".view-head .back-btn")).not.toBeNull();
      expect(copy?.querySelector(".view-head .view-title")?.textContent).toBe("Home");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("a swipe right on a tab's first page does nothing; on a page opened from Browse it goes back", async () => {
    setWidth(390);
    stubMediaLive({ wide: false });
    try {
      const { container } = render(<App />);
      await screen.findByText("Do laundry");
      flick(container.querySelector(".main") as HTMLElement, 40, 240, 0);
      await act(async () => {});
      expect(title(container)).toBe("Today");
      expect(container.querySelector(".view-ghost")).toBeNull();
      const tabs = screen.getByRole("navigation", { name: "Tabs" });
      fireEvent.click(within(tabs).getByRole("button", { name: "Browse" }));
      await waitFor(() => expect(title(container)).toBe("Browse"));
      fireEvent.click(within(container.querySelector(".sidebar.browse") as HTMLElement).getByText("Home"));
      await waitFor(() => expect(title(container)).toBe("Home"));
      flick(container.querySelector(".main") as HTMLElement, 40, 240, 1000);
      await waitFor(() => expect(title(container)).toBe("Browse"));
    } finally {
      vi.unstubAllGlobals();
      setWidth(1024);
    }
  });

  it("a drag back let go short, after the page behind has landed, brings the page back and drops its copy", async () => {
    setWidth(390);
    stubMediaLive({ wide: false });
    try {
      const { container } = render(<App />);
      await screen.findByText("Do laundry");
      const tabs = screen.getByRole("navigation", { name: "Tabs" });
      fireEvent.click(within(tabs).getByRole("button", { name: "Browse" }));
      await waitFor(() => expect(title(container)).toBe("Browse"));
      fireEvent.click(within(container.querySelector(".sidebar.browse") as HTMLElement).getByText("Home"));
      await waitFor(() => expect(title(container)).toBe("Home"));
      const main = container.querySelector(".main") as HTMLElement;
      act(() => {
        touch("touchstart", main, 40, 300, 0);
        touch("touchmove", main, 70, 302, 10);
      });
      // The page behind loads under the copy while the finger is still down.
      await waitFor(() => expect(title(container)).toBe("Browse"));
      expect(document.querySelector(".view-ghost.dragging")).not.toBeNull();
      // A slow finger that rests before lifting: not a flick, not far enough.
      act(() => {
        touch("touchmove", main, 72, 302, 1000);
        touch("touchend", main, 72, 302, 1100);
      });
      await waitFor(() => expect(title(container)).toBe("Home"));
      await waitFor(() => expect(document.querySelector(".view-ghost")).toBeNull());
    } finally {
      vi.unstubAllGlobals();
      setWidth(1024);
    }
  });
});

it("the page holds still while a field on Browse has focus", async () => {
  // WebKit would otherwise shift the whole page to reveal a focused field.
  setWidth(390);
  stubMediaLive({ wide: false });
  try {
    const { container } = render(<App />);
    await screen.findByText("Do laundry");
    const tabs = screen.getByRole("navigation", { name: "Tabs" });
    fireEvent.click(within(tabs).getByRole("button", { name: "Browse" }));
    await waitFor(() => expect(container.querySelector(".sidebar.browse")).not.toBeNull());
    fireEvent.click(screen.getByTitle("Add project"));
    const field = await screen.findByPlaceholderText("Project name");
    act(() => field.focus());
    await waitFor(() => expect(mockPageScrollHeld()).toBe(true));
    act(() => field.blur());
    await waitFor(() => expect(mockPageScrollHeld()).toBe(false));
  } finally {
    vi.unstubAllGlobals();
    setWidth(1024);
  }
});

describe("the ••• on a project, label or filter page", () => {
  const open = async (name: string) => {
    const r = render(<App />);
    await waitFor(() => expect(r.container.querySelector(".view-title")).not.toBeNull());
    fireEvent.click(within(r.container.querySelector(".sidebar") as HTMLElement).getByText(name));
    await waitFor(() => expect(r.container.querySelector(".view-title")?.textContent).toBe(name));
    return r;
  };
  const more = (c: HTMLElement) => c.querySelector(".view-head .view-more") as HTMLElement;
  const popup = () => document.querySelector(".row-menu") as HTMLElement;
  const pick = (c: HTMLElement, item: string) => {
    fireEvent.click(more(c));
    fireEvent.click(within(popup()).getByText(item));
  };

  it.each(["Inbox", "Today", "Upcoming"])("%s has none", async (name) => {
    const { container } = await open(name);
    expect(more(container)).toBeNull();
  });

  const titleField = (c: HTMLElement) => c.querySelector(".view-head input") as HTMLInputElement;

  it("Edit turns the title into the field, with no popup over it", async () => {
    const { container } = await open("Home");
    pick(container, "Edit");
    expect(popup()).toBeNull();
    const field = titleField(container);
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe("Home");
    expect(field.closest(".view-title")).not.toBeNull();
    expect((container.querySelector("h1.view-title") as HTMLElement).hidden).toBe(true);
  });

  it("Enter renames a project, keeping the page's title in sync", async () => {
    const { container } = await open("Home");
    pick(container, "Edit");
    const field = titleField(container);
    fireEvent.change(field, { target: { value: "House" } });
    fireEvent.submit(field);
    await waitFor(() => expect(container.querySelector("h1.view-title")?.textContent).toBe("House"));
    expect(titleField(container)).toBeNull();
    expect((container.querySelector("h1.view-title") as HTMLElement).hidden).toBe(false);
    expect(within(container.querySelector(".sidebar") as HTMLElement).getByText("House")).toBeTruthy();
  });

  it.each([
    ["project", "Home", "House"],
    ["label", "errand", "chores"],
    ["filter", "Important", "Top"],
  ])("a new %s name shows at once, with no fade", async (_kind, from, to) => {
    const { container } = await open(from);
    await act(async () => {});
    const page = (container.querySelector(".content") as HTMLElement).className;
    const heading = () => container.querySelector("h1.view-title")?.textContent;
    pick(container, "Edit");
    const field = titleField(container);
    fireEvent.change(field, { target: { value: to } });
    // A filter's Enter waits for its live check, which the field starts valid.
    await act(async () => {});
    fireEvent.submit(field);
    // A filter's save also asks the backend, so it lands a tick later.
    await waitFor(() => expect(titleField(container)).toBeNull());
    expect(heading()).toBe(to);
    await waitFor(() =>
      expect(within(container.querySelector(".sidebar") as HTMLElement).getByText(to)).toBeTruthy(),
    );
    await act(async () => {});
    expect(heading()).toBe(to);
    expect((container.querySelector(".content") as HTMLElement).className).toBe(page);
  });

  it("a page's new name reaches its sidebar row in the same frame", async () => {
    const { container } = await open("Home");
    pick(container, "Edit");
    const field = titleField(container);
    fireEvent.change(field, { target: { value: "House" } });
    fireEvent.submit(field);
    const sidebar = container.querySelector(".sidebar") as HTMLElement;
    expect(within(sidebar).getByText("House")).toBeTruthy();
    expect(within(sidebar).queryByText("Home")).toBeNull();
  });

  it("a filter's new query shows at once", async () => {
    const { container } = await open("Important");
    pick(container, "Edit");
    const query = container.querySelector(".view-edit-query textarea") as HTMLTextAreaElement;
    fireEvent.change(query, { target: { value: "p2" } });
    await waitFor(() => expect(container.querySelector(".view-edit-query .filter-problem")).toBeNull());
    await act(async () => {});
    fireEvent.submit(titleField(container));
    await waitFor(() => expect(container.querySelector(".view-sub.mono")?.textContent).toBe("p2"));
  });

  it("a filter the backend rejects on save shows its message and stays in edit, unsaved", async () => {
    const sent = await rejectFilterCheck("Invalid filter: boom");
    try {
      const { container } = await open("Important");
      pick(container, "Edit");
      const query = container.querySelector(".view-edit-query textarea") as HTMLTextAreaElement;
      fireEvent.change(query, { target: { value: "p2" } });
      const save = within(container.querySelector(".view-edit-query") as HTMLElement).getByText(
        "Save",
      ) as HTMLButtonElement;
      await waitFor(() => expect(save.disabled).toBe(false));
      fireEvent.click(save);
      await waitFor(() =>
        expect(container.querySelector(".view-edit-query .filter-problem")?.textContent).toBe(
          "Invalid filter: boom",
        ),
      );
      expect(titleField(container)).not.toBeNull();
      expect(query.value).toBe("p2");
      expect(sent).not.toContain("filter_update");
    } finally {
      delete window.__TAURI__;
    }
  });

  it("a name can go back to what it was", async () => {
    const { container } = await open("Home");
    const rename = async (to: string) => {
      pick(container, "Edit");
      const field = titleField(container);
      fireEvent.change(field, { target: { value: to } });
      fireEvent.submit(field);
      await waitFor(() =>
        expect(within(container.querySelector(".sidebar") as HTMLElement).getByText(to)).toBeTruthy(),
      );
      await act(async () => {});
    };
    await rename("House");
    await rename("Home");
    expect(container.querySelector("h1.view-title")?.textContent).toBe("Home");
    await rename("House");
    expect(container.querySelector("h1.view-title")?.textContent).toBe("House");
  });

  it("opening another page still fades", async () => {
    const { container } = await open("Home");
    await act(async () => {});
    const page = (container.querySelector(".content") as HTMLElement).className;
    fireEvent.click(within(container.querySelector(".sidebar") as HTMLElement).getByText("Trip"));
    await waitFor(() => expect(container.querySelector("h1.view-title")?.textContent).toBe("Trip"));
    await waitFor(() =>
      expect((container.querySelector(".content") as HTMLElement).className).not.toBe(page),
    );
  });

  it("renames a label from its page", async () => {
    const { container } = await open("errand");
    pick(container, "Edit");
    const field = titleField(container);
    fireEvent.change(field, { target: { value: "chores" } });
    fireEvent.submit(field);
    await waitFor(() => expect(container.querySelector("h1.view-title")?.textContent).toBe("chores"));
  });

  it.each([
    ["a click outside", () => fireEvent.click(document.body)],
    ["Escape", (f: HTMLElement) => fireEvent.keyDown(f, { key: "Escape" })],
  ])("%s leaves the title as it was", async (_how, leave) => {
    const { container } = await open("Home");
    pick(container, "Edit");
    const field = titleField(container);
    fireEvent.change(field, { target: { value: "House" } });
    leave(field);
    expect(titleField(container)).toBeNull();
    expect(container.querySelector("h1.view-title")?.textContent).toBe("Home");
  });

  it("an empty name changes nothing", async () => {
    const { container } = await open("Home");
    pick(container, "Edit");
    const field = titleField(container);
    fireEvent.change(field, { target: { value: "  " } });
    fireEvent.submit(field);
    expect(titleField(container)).toBeNull();
    expect(container.querySelector("h1.view-title")?.textContent).toBe("Home");
  });

  it("a filter's name is its title and its query takes the line under it", async () => {
    const { container } = await open("Important");
    expect(container.querySelector(".view-sub.mono")).not.toBeNull();
    pick(container, "Edit");
    expect(popup()).toBeNull();
    const name = titleField(container);
    expect(document.activeElement).toBe(name);
    expect(name.value).toBe("Important");
    expect(container.querySelector(".view-sub.mono")).toBeNull();
    const query = container.querySelector(".list-body .view-edit-query textarea") as HTMLTextAreaElement;
    // Moving between the two isn't leaving.
    fireEvent.click(query);
    expect(titleField(container)).not.toBeNull();
    fireEvent.change(name, { target: { value: "Top" } });
    fireEvent.change(query, { target: { value: "p1 &" } });
    const save = within(container.querySelector(".view-edit-query") as HTMLElement).getByText(
      "Save",
    ) as HTMLButtonElement;
    await waitFor(() => expect(container.querySelector(".view-edit-query .filter-problem")).not.toBeNull());
    expect(save.disabled).toBe(true);
    fireEvent.submit(name);
    expect(titleField(container)).not.toBeNull();
    fireEvent.change(query, { target: { value: "p1" } });
    await waitFor(() => expect(save.disabled).toBe(false));
    fireEvent.click(save);
    await waitFor(() => expect(container.querySelector("h1.view-title")?.textContent).toBe("Top"));
    expect(container.querySelector(".view-sub.mono")?.textContent).toBe("p1");
  });

  it("leaving a filter's page closes its edit", async () => {
    const { container } = await open("Important");
    pick(container, "Edit");
    fireEvent.click(within(container.querySelector(".view-edit-query") as HTMLElement).getByText("Cancel"));
    expect(titleField(container)).toBeNull();
    pick(container, "Edit");
    fireEvent.click(within(container.querySelector(".sidebar") as HTMLElement).getByText("Inbox"));
    await waitFor(() => expect(container.querySelector("h1.view-title")?.textContent).toBe("Inbox"));
    expect(titleField(container)).toBeNull();
    expect(container.querySelector(".view-edit-query")).toBeNull();
  });

  it("deletes after asking, then goes to the Inbox", async () => {
    const { container } = await open("Home");
    pick(container, "Delete");
    expect(popup().querySelector(".confirm-title")?.textContent).toBe("Delete “Home”?");
    expect(popup().querySelector(".confirm-detail")?.textContent).toBe(
      "Its 3 tasks, 1 completed task and 1 section go too. This can’t be undone.",
    );
    fireEvent.click(within(popup()).getByText("Delete"));
    await waitFor(() => expect(container.querySelector(".view-title")?.textContent).toBe("Inbox"));
  });

  it("••• closes it again, and so does a click outside", async () => {
    const { container } = await open("Home");
    fireEvent.click(more(container));
    expect(popup()).not.toBeNull();
    fireEvent.click(more(container));
    expect(popup()).toBeNull();
    fireEvent.click(more(container));
    fireEvent.click(document.body);
    expect(popup()).toBeNull();
  });
});

it("opening Search and leaving at once doesn't focus the box after the app is gone", async () => {
  const r = render(<App />);
  await screen.findByText("Do laundry");
  fireEvent.click(document.querySelector(".search-btn") as HTMLElement);
  r.unmount();
  // The focus is queued for after the screen mounts; once the app is gone it must not run
  // (in a test file's teardown there is no document left for it to search).
  const lookup = vi.spyOn(document, "querySelector");
  await new Promise((done) => setTimeout(done, 150));
  expect(lookup).not.toHaveBeenCalled();
  lookup.mockRestore();
});

it("every button has a name: Today, the task view and its •••, a project page and its •••", async () => {
  setWidth(1024);
  const { container } = render(<App />);
  await screen.findByText("Do laundry");
  const nameless = () =>
    screen.queryAllByRole("button", { name: "", hidden: true }).map((b) => b.outerHTML.slice(0, 120));
  expect(nameless()).toEqual([]);
  fireEvent.click(rowOf(container, "t-laundry").querySelector(".task-body") as HTMLElement);
  fireEvent.click(await screen.findByRole("button", { name: "Task options" }));
  expect(nameless()).toEqual([]);
  fireEvent.click(container.querySelector(".tv-scrim") as HTMLElement);
  await waitFor(() => expect(container.querySelector(".tv-sheet")).toBeNull());
  fireEvent.click(within(container.querySelector(".sidebar") as HTMLElement).getByText("Home"));
  fireEvent.click(await screen.findByRole("button", { name: "Project options" }));
  expect(nameless()).toEqual([]);
});

it("tells the widgets which completion mark to draw", async () => {
  localStorage.setItem("completion-icon", "pine");
  const set = vi.spyOn(mockHandlers, "set_completion_mark");
  render(<App />);
  await waitFor(() => expect(set).toHaveBeenCalledWith({ mark: "pine" }));
  localStorage.removeItem("completion-icon");
  set.mockRestore();
});
