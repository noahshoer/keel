// The task editor, with the clock at Friday 2026-10-30 noon.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorValues } from "../bindings";
import { blankValues } from "../core";
import { KEYBOARD_EVENT } from "../gestures/sheet-rules";
import * as fx from "../ipc/fixtures";
import { mockPageScrollHeld } from "../ipc/mock";
import { CheckSmallIcon } from "../shell/icons";
import { stubMedia } from "../test/media";
import { stubSlides, unstubSlides } from "../test/slides";
import { loadCoreForTests } from "../test/wasm";
import { TaskEditor } from "./TaskEditor";

beforeAll(() => {
  loadCoreForTests();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 30, 12));
});

afterAll(() => {
  vi.useRealTimers();
});

let onSubmit = vi.fn<(v: EditorValues) => void>();
let onCancel = vi.fn<(by: "key" | "pointer") => void>();

beforeEach(() => {
  onSubmit = vi.fn();
  onCancel = vi.fn();
});

function adding() {
  render(
    <TaskEditor
      initial={blankValues("p-inbox", null, "", [])}
      projects={fx.projects}
      sections={fx.sections}
      labels={fx.labels}
      submitText="Add task"
      onSubmit={onSubmit}
      onCancel={onCancel}
      onChanged={() => {}}
      titleRef={createRef()}
    />,
  );
  return screen.getByPlaceholderText(
    "Task name — try “Call mom tomorrow 5pm p1 #Home @phone”",
  ) as HTMLTextAreaElement;
}

const type = (title: HTMLTextAreaElement, text: string) =>
  fireEvent.change(title, { target: { value: text } });
const marks = () =>
  [...document.querySelectorAll(".title-mirror mark")].map((m) => `${m.className}:${m.textContent}`);
const backspaceAt = (title: HTMLTextAreaElement, at: number) => {
  title.setSelectionRange(at, at);
  return fireEvent.keyDown(title, { key: "Backspace" });
};

/** The pills' titles, in the row's order. */
const pillTitles = () => [...document.querySelectorAll<HTMLElement>(".chips .chip-btn")].map((b) => b.title);

const PILLS = [
  "Date",
  "Deadline: the date it must be done by",
  "Priority",
  "Project / section",
  "Labels",
  "Reminders",
  "Repeat",
];

it("with a mouse too, clicking the title or description closes a picker", () => {
  const title = adding();
  fireEvent.click(screen.getByTitle("Priority"));
  fireEvent.pointerUp(title);
  expect(document.querySelector(".popover")).toBeNull();
  fireEvent.click(screen.getByTitle("Priority"));
  fireEvent.pointerUp(screen.getByPlaceholderText("Description"));
  expect(document.querySelector(".popover")).toBeNull();
  cleanup();
});

it("keeps the title on one line: pasted line breaks become spaces", () => {
  const title = adding();
  type(title, "Pack\nthe bags");
  expect(title.value).toBe("Pack the bags");
  cleanup();
});

describe("the description", () => {
  const desc = () => screen.getByPlaceholderText("Description") as HTMLTextAreaElement;

  it("grows with its text, as the title does", () => {
    adding();
    expect(desc().tagName).toBe("TEXTAREA");
    fireEvent.change(desc(), { target: { value: "Passport,\ncharger" } });
    expect(document.querySelector(".desc-mirror")?.textContent).toContain("Passport,\ncharger");
    cleanup();
  });

  it("takes Enter as a new line, and saves it", () => {
    const title = adding();
    type(title, "Pack");
    fireEvent.change(desc(), { target: { value: "Passport,\ncharger" } });
    expect(fireEvent.keyDown(desc(), { key: "Enter" })).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.submit(document.querySelector("form.editor") as HTMLFormElement);
    expect(onSubmit.mock.calls[0]?.[0].description).toBe("Passport,\ncharger");
    cleanup();
  });

  it("hands the cursor to the title once the card is empty for the next task", () => {
    const title = adding();
    type(title, "Pack");
    desc().focus();
    fireEvent.submit(document.querySelector("form.editor") as HTMLFormElement);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(title);
    cleanup();
  });

  it("keeps the cursor when there's nothing to save yet", () => {
    adding();
    desc().focus();
    fireEvent.submit(document.querySelector("form.editor") as HTMLFormElement);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(desc());
    cleanup();
  });

  it("submits on Cmd or Ctrl+Enter", () => {
    const title = adding();
    type(title, "Pack");
    expect(fireEvent.keyDown(desc(), { key: "Enter", metaKey: true })).toBe(false);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    type(title, "Pack again");
    fireEvent.keyDown(desc(), { key: "Enter", ctrlKey: true });
    expect(onSubmit).toHaveBeenCalledTimes(2);
    cleanup();
  });
});

describe("the Streak pill", () => {
  const pill = () => document.querySelector<HTMLButtonElement>('button[title="Streak"]');
  afterEach(cleanup);

  it("is there only with a repeat, and highlights what's typed", () => {
    const title = adding();
    type(title, "Run streak");
    expect(pill()).toBeNull();
    expect(marks()).toEqual([]);
    type(title, "Run every day");
    expect(pill()?.textContent).toBe("+ Streak");
    expect(pill()?.className).toContain("pill-offer");
    type(title, "Run every day streak 30");
    expect(pill()?.textContent).toBe("Streak 30");
    expect(pill()?.className).toContain("pill-set");
    expect(marks()).toContain("hl hl-streak:streak 30");
  });

  const goal = () => document.querySelector<HTMLInputElement>(".streak-goal-pop input");

  it("a tap turns it on and opens the goal, focused", () => {
    const title = adding();
    type(title, "Run every day");
    expect(goal()).toBeNull();
    fireEvent.click(pill() as HTMLButtonElement);
    expect(pill()?.getAttribute("aria-pressed")).toBe("true");
    expect(pill()?.textContent).toBe("Streak");
    expect(document.activeElement).toBe(goal());
    // Tapping it again only closes it.
    fireEvent.click(pill() as HTMLButtonElement);
    expect(goal()).toBeNull();
    expect(pill()?.getAttribute("aria-pressed")).toBe("true");
  });

  it("the goal shows on the pill as it's typed, digits only", () => {
    const title = adding();
    type(title, "Run every day");
    fireEvent.click(pill() as HTMLButtonElement);
    fireEvent.change(goal() as HTMLInputElement, { target: { value: "3a0" } });
    expect(goal()?.value).toBe("30");
    expect(pill()?.textContent).toBe("Streak 30");
    fireEvent.change(goal() as HTMLInputElement, { target: { value: "" } });
    expect(pill()?.textContent).toBe("Streak");
  });

  it("opens on a typed goal, which stays typed until it changes", () => {
    const title = adding();
    type(title, "Run every day streak 30");
    fireEvent.click(pill() as HTMLButtonElement);
    expect(goal()?.value).toBe("30");
    expect(title.value).toBe("Run every day streak 30");
    fireEvent.change(goal() as HTMLInputElement, { target: { value: "40" } });
    expect(title.value).toBe("Run every day");
    expect(pill()?.textContent).toBe("Streak 40");
  });

  it("Enter closes the popover without saving the task", () => {
    const title = adding();
    type(title, "Run every day");
    fireEvent.click(pill() as HTMLButtonElement);
    const pressed = fireEvent.keyDown(goal() as HTMLInputElement, { key: "Enter" });
    expect(pressed).toBe(false);
    expect(goal()).toBeNull();
    expect(document.activeElement).toBe(title);
  });

  it("Remove streak turns it off, and it goes when the repeat does", () => {
    const title = adding();
    type(title, "Run every day");
    fireEvent.click(pill() as HTMLButtonElement);
    fireEvent.click(screen.getByTitle("Remove streak"));
    expect(goal()).toBeNull();
    expect(pill()?.textContent).toBe("+ Streak");
    fireEvent.click(pill() as HTMLButtonElement);
    type(title, "Run");
    expect(pill()).toBeNull();
  });
});

describe("a card too long for the screen", () => {
  beforeEach(() => {
    stubMedia({ coarse: true });
    vi.stubGlobal("visualViewport", Object.assign(new EventTarget(), { offsetTop: 0, height: 478 }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  const form = () => document.querySelector<HTMLFormElement>("form.editor");
  const text = () => document.querySelector<HTMLElement>(".editor-text");

  it("scrolls the title and description together, and not the pills or save button", () => {
    const title = adding();
    type(title, "Call mom tomorrow");
    expect(text()?.contains(title)).toBe(true);
    expect(text()?.contains(screen.getByPlaceholderText("Description"))).toBe(true);
    expect(text()?.querySelector(".chips")).toBeNull();
    expect(text()?.contains(screen.getByRole("button", { name: "Add task" }))).toBe(false);
  });

  it("knows the room it has above the keyboard", () => {
    adding();
    expect(form()?.style.getPropertyValue("--card-room")).toBe("478px");
  });

  it("makes way for an open picker", () => {
    adding();
    expect(form()?.className).not.toContain("picking");
    fireEvent.click(screen.getByTitle("Priority"));
    expect(form()?.className).toContain("picking");
  });
});

describe("on touch", () => {
  beforeEach(() => {
    stubMedia({ coarse: true });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  const form = () => document.querySelector<HTMLFormElement>("form.editor");

  it("sits on the keyboard, outside anything that would move it", () => {
    const { container } = render(<div data-testid="host" />);
    adding();
    expect(form()?.className).toContain("on-keyboard");
    expect(form()?.parentElement).toBe(document.body);
    expect(container.querySelector("form")).toBeNull();
  });

  // The long hint was cut at "Call mom tomorrow", before the part that teaches anything.
  it("on the phone layout, hints with an example that fits a line", () => {
    stubMedia({ coarse: true, other: true });
    render(
      <TaskEditor
        initial={blankValues("p-inbox", null, "", [])}
        projects={fx.projects}
        sections={fx.sections}
        labels={fx.labels}
        submitText="Add task"
        onSubmit={onSubmit}
        onCancel={onCancel}
        onChanged={() => {}}
        titleRef={createRef()}
      />,
    );
    expect(document.querySelector(".title-input")?.getAttribute("placeholder")).toBe(
      "Try “Call mom 5pm p1 #Home @phone”",
    );
  });

  describe("when a phrase fills a pill out of view", () => {
    const rect = (left: number, right: number) => ({ left, right }) as DOMRect;
    const row = () => document.querySelector<HTMLElement>(".chips") as HTMLElement;
    /** Lays the row out with the Labels pill past the save button. */
    const layOut = () => {
      row().getBoundingClientRect = () => rect(12, 380);
      (document.querySelector(".btn-save") as HTMLElement).getBoundingClientRect = () => rect(340, 384);
      screen.getByTitle("Labels").getBoundingClientRect = () => rect(300, 420);
      screen.getByTitle("Priority").getBoundingClientRect = () => rect(100, 200);
    };

    it("scrolls the row to it, clear of the save button", () => {
      const title = adding();
      layOut();
      type(title, "Call mom @phone");
      expect(row().scrollLeft).toBe(88);
    });

    it("leaves the row alone for a pill already in view", () => {
      const title = adding();
      layOut();
      type(title, "Call mom p1");
      expect(row().scrollLeft).toBe(0);
    });

    it("leaves the row alone when the phrase goes", () => {
      const title = adding();
      layOut();
      type(title, "Call mom @phone");
      row().scrollLeft = 0;
      type(title, "Call mom");
      expect(row().scrollLeft).toBe(0);
    });

    it("leaves the row alone for plain typing", () => {
      const title = adding();
      layOut();
      type(title, "Call mom @phone");
      row().scrollLeft = 0;
      type(title, "Call mom @phone soon");
      expect(row().scrollLeft).toBe(0);
    });

    it("leaves the row alone while a pick's menu is open, then shows the pill it filled", () => {
      adding();
      layOut();
      fireEvent.click(screen.getByTitle("Labels"));
      fireEvent.click(screen.getByText("errand"));
      expect(row().scrollLeft).toBe(0);
      fireEvent.click(screen.getByTitle("Labels"));
      expect(row().scrollLeft).toBe(88);
    });

    it("stops with a filled date whole", () => {
      const title = adding();
      layOut();
      screen.getByTitle("Date").getBoundingClientRect = () => rect(60, 220);
      type(title, "Call mom tomorrow @phone");
      expect(row().scrollLeft).toBe(48);
    });
  });

  describe("the order of the pills", () => {
    const order = pillTitles;
    const pickPriority = (n: number) => {
      fireEvent.click(screen.getByTitle("Priority"));
      fireEvent.click(screen.getByText(`Priority ${n}`));
    };

    it("puts the filled pills first, in the order they were typed", () => {
      const title = adding();
      type(title, "Call mom tomorrow");
      type(title, "Call mom tomorrow 5pm");
      type(title, "Call mom tomorrow 5pm p2");
      type(title, "Call mom tomorrow 5pm p2 #Home");
      expect(order()).toEqual([
        "Date",
        "Priority",
        "Project / section",
        "Deadline: the date it must be done by",
        "Labels",
        "Reminders",
        "Repeat",
      ]);
    });

    it("keeps a pill filled before the date ahead of it", () => {
      const title = adding();
      type(title, "Call mom p2");
      type(title, "Call mom p2 tomorrow");
      expect(order().slice(0, 2)).toEqual(["Priority", "Date"]);
    });

    it("counts a pill picked by hand the same as a typed one", () => {
      const title = adding();
      pickPriority(2);
      type(title, "Call mom tomorrow");
      expect(order().slice(0, 2)).toEqual(["Priority", "Date"]);
    });

    it("puts a pill picked after the date behind it", () => {
      const title = adding();
      type(title, "Call mom tomorrow");
      pickPriority(2);
      expect(order().slice(0, 2)).toEqual(["Date", "Priority"]);
    });

    it("pasted all at once: the title's order", () => {
      const title = adding();
      type(title, "Call mom #Home p2 tomorrow");
      expect(order().slice(0, 3)).toEqual(["Project / section", "Priority", "Date"]);
    });

    it("doesn't move a pill whose value changes", () => {
      const title = adding();
      type(title, "Call mom tomorrow");
      type(title, "Call mom tomorrow p2");
      type(title, "Call mom friday p2");
      expect(order().slice(0, 2)).toEqual(["Date", "Priority"]);
    });

    it("keeps the date's place while it's retyped letter by letter", () => {
      const title = adding();
      type(title, "Call mom tomorrow p2");
      for (const text of ["Call mom tomorro p2", "Call mom tom p2", "Call mom to p2", "Call mom p2"]) {
        type(title, text);
        expect(order().slice(0, 2)).toEqual(["Date", "Priority"]);
      }
      for (const text of ["Call mom m p2", "Call mom mon p2", "Call mom mond p2", "Call mom monday p2"]) {
        type(title, text);
        expect(order().slice(0, 2)).toEqual(["Date", "Priority"]);
      }
    });

    it("sends a pill emptied and filled again to the end once another pill filled between", () => {
      const title = adding();
      type(title, "Call mom tomorrow p2");
      type(title, "Call mom p2");
      type(title, "Call mom p2 #Home");
      type(title, "Call mom p2 #Home tomorrow");
      expect(order().slice(0, 3)).toEqual(["Priority", "Project / section", "Date"]);
    });

    it("holds still while the date card adds a repeat", async () => {
      adding();
      fireEvent.click(screen.getByTitle("Date"));
      fireEvent.click(screen.getByText("Pick a date and time"));
      const card = () => document.querySelector(".scheduler") as HTMLElement;
      await waitFor(() => expect(card()?.textContent).toMatch(/Repeat/), { timeout: 2000 });
      const before = order();
      fireEvent.click(within(card()).getByRole("button", { name: /^Repeat/ }));
      fireEvent.click(screen.getByText("Every week on Friday"));
      expect(card()).not.toBeNull();
      expect(order().slice(0, before.length)).toEqual(before);
    });

    it("holds still while a picker is open", () => {
      const title = adding();
      type(title, "Call mom tomorrow");
      fireEvent.click(screen.getByTitle("Labels"));
      fireEvent.click(screen.getByText("errand"));
      expect(order().slice(0, 2)).toEqual(["Date", "Deadline: the date it must be done by"]);
      fireEvent.click(screen.getByTitle("Labels"));
      expect(order().slice(0, 2)).toEqual(["Date", "Labels"]);
    });

    it("fills the date a repeat sets before the repeat, then offers the streak", () => {
      const title = adding();
      type(title, "Call mom p2");
      type(title, "Call mom p2 every day");
      expect(order().slice(0, 4)).toEqual(["Priority", "Date", "Repeat", "Streak"]);
    });

    it("keeps the streak offer after every filled pill", () => {
      const title = adding();
      type(title, "Call mom every day");
      type(title, "Call mom every day #Home");
      expect(order().slice(0, 4)).toEqual(["Date", "Repeat", "Project / section", "Streak"]);
    });

    it("goes back to the usual order once the task is added", () => {
      const title = adding();
      type(title, "Call mom p2 tomorrow");
      fireEvent.keyDown(title, { key: "Enter" });
      expect(order()).toEqual(PILLS);
    });
  });

  it("scrolls its pills in the approved order, with a fixed save button and no Cancel", () => {
    adding();
    const pills = pillTitles();
    expect(pills).toEqual(PILLS);
    const save = screen.getByRole("button", { name: "Add task" });
    expect(save.closest(".chips")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("a tap outside cancels; with a picker open it closes the picker first", () => {
    adding();
    fireEvent.click(screen.getByTitle("Priority"));
    expect(document.querySelector(".popover")).not.toBeNull();
    fireEvent.click(document.querySelector(".pop-backdrop") as Element);
    expect(document.querySelector(".popover")).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector(".editor-scrim") as Element, { detail: 1 });
    expect(onCancel).toHaveBeenCalledTimes(1);
    // A tap, so the "+ Add task" row isn't focused (and ringed) after it (#46).
    expect(onCancel).toHaveBeenCalledWith("pointer");
  });

  it("keeps the title focused when a pill, a picker or the area outside is pressed", () => {
    adding();
    expect(fireEvent.mouseDown(screen.getByTitle("Priority"))).toBe(false);
    fireEvent.click(screen.getByTitle("Priority"));
    expect(fireEvent.mouseDown(document.querySelector(".pop-backdrop") as Element)).toBe(false);
    expect(fireEvent.mouseDown(screen.getByText("Priority 1"))).toBe(false);
  });

  it("lets a text field take focus", () => {
    adding();
    expect(fireEvent.mouseDown(screen.getByPlaceholderText("Description"))).toBe(true);
  });

  it("dims the page from outside the card, which would dim the card's own color from inside", () => {
    adding();
    expect(document.querySelector(".editor-scrim")?.closest("form")).toBeNull();
    fireEvent.click(screen.getByTitle("Priority"));
    expect(document.querySelector(".pop-backdrop")?.closest("form")).toBeNull();
  });

  it("keeps one dim layer as pickers open and close, so it doesn't flash", () => {
    adding();
    const dim = document.querySelector(".editor-scrim");
    fireEvent.click(screen.getByTitle("Priority"));
    expect(document.querySelector(".pop-backdrop")).toBe(dim);
    expect(document.querySelector(".editor-scrim")).toBe(dim);
    fireEvent.click(dim as Element);
    expect(document.querySelector(".popover")).toBeNull();
    expect(document.querySelector(".editor-scrim")).toBe(dim);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("fits the card in the room above the keyboard, so long text scrolls and it stays on screen", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
    expect(css).toMatch(/\.editor\.on-keyboard \{[^}]*max-height: calc\(var\(--card-room/);
    expect(css).toMatch(/\.on-keyboard \.editor-text \{[^}]*overflow-y: auto/);
  });

  it("floats a small gap above the keyboard", () => {
    vi.stubGlobal("visualViewport", Object.assign(new EventTarget(), { offsetTop: 0, height: 546 }));
    const client = vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(874);
    adding();
    expect(document.querySelector<HTMLElement>("form.editor")?.style.bottom).toBe("336px");
    client.mockRestore();
  });

  it("fades the pills only while one runs under the save button", () => {
    adding();
    const row = document.querySelector(".chips") as HTMLElement;
    const actions = () => document.querySelector(".editor-actions")?.className;
    Object.defineProperties(row, {
      clientWidth: { configurable: true, value: 300 },
      scrollWidth: { configurable: true, value: 700 },
    });
    fireEvent.scroll(row);
    expect(actions()).toContain("pills-run-on");
    expect(actions()).not.toContain("pills-run-back");
    row.scrollLeft = 100;
    fireEvent.scroll(row);
    expect(actions()).toContain("pills-run-on");
    expect(actions()).toContain("pills-run-back");
    row.scrollLeft = 400;
    fireEvent.scroll(row);
    expect(actions()).not.toContain("pills-run-on");
    expect(actions()).toContain("pills-run-back");
  });

  it("the open Priority pill keeps its color", () => {
    adding();
    const pill = () => screen.getByTitle("Priority");
    fireEvent.click(pill());
    expect(pill().className).not.toContain("pill-tinted");
    fireEvent.click(screen.getByText("Priority 1"));
    fireEvent.click(pill());
    expect(pill().className).toContain("chip-open");
    expect(pill().className).toContain("pill-p1");
    expect(pill().className).toContain("pill-tinted");
  });

  describe("a pill that's been filled out", () => {
    const filled = () =>
      [...document.querySelectorAll<HTMLElement>(".chips .chip-btn.pill-set")].map((b) => b.title);

    it("none are on an empty card", () => {
      adding();
      expect(filled()).toEqual([]);
    });

    it("shows on every pill a phrase fills", () => {
      const title = adding();
      type(title, "Call mom tomorrow p1 #Home @errand {nov 9} every day");
      // In the title's order, filled first.
      expect(filled()).toEqual([
        "Date",
        "Priority",
        "Project / section",
        "Labels",
        "Deadline: the date it must be done by",
        "Repeat",
      ]);
      type(title, "Call mom");
      expect(filled()).toEqual([]);
    });

    it("shows on a pill picked by hand, and the reminders too", async () => {
      const title = adding();
      type(title, "Call mom tomorrow");
      fireEvent.click(screen.getByTitle("Priority"));
      fireEvent.click(screen.getByText("Priority 2"));
      expect(filled()).toEqual(["Date", "Priority"]);
      fireEvent.click(screen.getByTitle("Reminders"));
      // "tomorrow" has no time: the choices are days before, once the all-day time is read.
      fireEvent.click(await screen.findByText("1 day before"));
      expect(filled()).toContain("Reminders");
    });

    it("the Inbox doesn't count: it's where a task goes unless told otherwise", () => {
      const title = adding();
      type(title, "Call mom #Home");
      expect(filled()).toContain("Project / section");
      type(title, "Call mom");
      expect(filled()).not.toContain("Project / section");
    });
  });

  describe("a name that doesn't exist yet", () => {
    it("fills the project and labels pills yellow", () => {
      const title = adding();
      type(title, "Buy ink #wrok @errands");
      const loc = screen.getByTitle("Project / section");
      expect(loc.className).toContain("pill-new");
      expect(loc.textContent).toContain("wrok");
      expect(loc.textContent).not.toContain("#");
      expect(screen.getByTitle("Labels").className).toContain("pill-new");
    });

    it("stays yellow when its picker opens, and is marked open", () => {
      const title = adding();
      type(title, "Buy ink #wrok");
      const loc = screen.getByTitle("Project / section");
      fireEvent.click(loc);
      expect(loc.className).toContain("pill-new");
      expect(loc.className).toContain("chip-open");
    });

    it("a known label doesn't", () => {
      const title = adding();
      type(title, "@errand");
      expect(screen.getByTitle("Labels").className).not.toContain("pill-new");
      expect(document.querySelector(".pill-new")).toBeNull();
    });
  });

  it("the Priority pill shows a flag, in its color once one is set", () => {
    adding();
    const pill = () => screen.getByTitle("Priority");
    expect(pill().querySelector(".chip-icon.pri-4 svg")).not.toBeNull();
    fireEvent.click(pill());
    fireEvent.click(screen.getByText("Priority 2"));
    expect(pill().querySelector(".chip-icon.pri-2 svg")).not.toBeNull();
    expect(pill().className).toContain("pill-p2");
  });

  it("the Project pill shows the icon of where the task goes", () => {
    adding();
    const pill = () => screen.getByTitle("Project / section");
    expect(pill().querySelector(".chip-icon.loc-inbox svg")).not.toBeNull();
    fireEvent.click(pill());
    fireEvent.click(screen.getByText("Trip"));
    expect(pill().querySelector(".chip-icon.loc-project svg")).not.toBeNull();
  });

  it("the Labels pill shows a tag", () => {
    adding();
    expect(screen.getByTitle("Labels").querySelector(".chip-icon svg")).not.toBeNull();
  });

  describe("making room for a calendar", () => {
    const title = () => document.querySelector(".title-input") as HTMLTextAreaElement;
    const focused = () => document.activeElement === title();

    it("the quick choices leave the keyboard up; the calendar lowers it", () => {
      adding();
      title().focus();
      fireEvent.click(screen.getByTitle("Date"));
      expect(focused()).toBe(true);
      fireEvent.click(screen.getByText("Pick a date and time"));
      expect(focused()).toBe(false);
    });

    const openDeadline = () => fireEvent.click(screen.getByTitle("Deadline: the date it must be done by"));
    /** On touch the calendar is built once the keyboard has started down and a frame has gone by. */
    const calendarIn = async () => {
      await act(async () => {
        window.dispatchEvent(
          new CustomEvent(KEYBOARD_EVENT, { detail: { kb: 0, secs: 0, ease: "", reduced: true } }),
        );
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      });
    };
    const openCalendar = async () => {
      fireEvent.click(screen.getByTitle("Date"));
      fireEvent.click(screen.getByText("Pick a date and time"));
      await calendarIn();
    };
    const day = (n: string) => screen.getByText(n, { selector: ".cal-day:not(.other)" });

    it("days before today are marked past and can still be picked", () => {
      adding();
      openDeadline();
      expect(day("12").classList.contains("past")).toBe(true);
      expect(day("29").classList.contains("past")).toBe(true);
      expect(day("30").classList.contains("past")).toBe(false);
      expect(day("30").classList.contains("is-today")).toBe(true);
      expect(day("31").classList.contains("past")).toBe(false);
      fireEvent.click(day("12"));
      expect(document.querySelector(".cal-day.selected.past")?.textContent).toBe("12");
    });

    it("the week starts on Monday unless this device chose another day", () => {
      const first = () => document.querySelector(".cal-dow")?.textContent;
      adding();
      openDeadline();
      expect(first()).toBe("M");
      cleanup();
      localStorage.setItem("week-start", "sunday");
      try {
        adding();
        openDeadline();
        expect(first()).toBe("S");
      } finally {
        localStorage.removeItem("week-start");
      }
    });

    it("the calendar's X, month and check share one row", () => {
      adding();
      openDeadline();
      const row = document.querySelector(".sched-head") as HTMLElement;
      expect(within(row).getByRole("button", { name: "Cancel" })).toBeTruthy();
      expect(row.querySelector(".cal-title")?.textContent).toBe("October 2026");
      expect(within(row).getByRole("button", { name: "Done" })).toBeTruthy();
    });

    it("the calendar's Done is the plain check, not the check-circle", () => {
      adding();
      openDeadline();
      const done = screen.getByRole("button", { name: "Done" }).querySelector("svg")?.innerHTML;
      const { container, unmount } = render(<CheckSmallIcon />);
      const plain = container.querySelector("svg")?.innerHTML;
      unmount();
      expect(done).toBe(plain);
    });

    it("Deadline leaves it up; a day selects and stays until the check", () => {
      adding();
      title().focus();
      openDeadline();
      expect(focused()).toBe(true);
      fireEvent.click(day("12"));
      expect(document.querySelector(".cal-day.selected")?.textContent).toBe("12");
      expect(focused()).toBe(true);
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(document.querySelector(".popover")).toBeNull();
      expect(focused()).toBe(true);
      expect(screen.getByTitle("Deadline: the date it must be done by").textContent).toContain("12");
    });

    it("the deadline has no No deadline row, and tapping its day clears it", () => {
      adding();
      openDeadline();
      expect(screen.queryByText("No deadline")).toBeNull();
      fireEvent.click(day("12"));
      expect(document.querySelector(".cal-day.selected")?.textContent).toBe("12");
      fireEvent.click(day("12"));
      expect(document.querySelector(".cal-day.selected")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(screen.getByTitle("Deadline: the date it must be done by").textContent).not.toContain("12");
    });

    it("only the deadline's calendar is compact, to fit above the keyboard", async () => {
      adding();
      openDeadline();
      expect(document.querySelector(".scheduler")?.className).toContain("scheduler-compact");
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      await openCalendar();
      expect(document.querySelector(".scheduler")?.className).not.toContain("scheduler-compact");
    });

    it("the X undoes the deadline and leaves the keyboard up", () => {
      adding();
      title().focus();
      openDeadline();
      fireEvent.click(day("12"));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(document.querySelector(".popover")).toBeNull();
      expect(focused()).toBe(true);
      expect(screen.getByTitle("Deadline: the date it must be done by").textContent).not.toContain("12");
    });

    it("the X undoes the date, time and repeat chosen in the date card", async () => {
      adding();
      title().focus();
      fireEvent.click(screen.getByTitle("Date"));
      fireEvent.click(screen.getByText("Pick a date and time"));
      await calendarIn();
      fireEvent.click(day("12"));
      fireEvent.click(
        within(document.querySelector(".scheduler") as HTMLElement).getByRole("button", { name: /^Repeat/ }),
      );
      fireEvent.click(screen.getByText("Every day"));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(focused()).toBe(true);
      expect(screen.getByTitle("Date").textContent).not.toContain("12");
      expect(screen.getByTitle("Repeat").textContent).not.toContain("Every day");
    });

    it("the quick choices need no check or X, with the keyboard still up", () => {
      adding();
      fireEvent.click(screen.getByTitle("Date"));
      expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
    });

    const desc = () => screen.getByPlaceholderText("Description") as HTMLTextAreaElement;

    it("lowers the keyboard from the description too, and goes back to it", async () => {
      adding();
      desc().focus();
      await openCalendar();
      expect(document.activeElement).not.toBe(desc());
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(document.activeElement).toBe(desc());
    });

    it("closing a picker from its own field goes back to the title", () => {
      adding();
      fireEvent.click(screen.getByTitle("Labels"));
      const find = screen.getByPlaceholderText("Find or add a label") as HTMLInputElement;
      find.focus();
      fireEvent.click(document.querySelector(".pop-backdrop") as Element);
      expect(focused()).toBe(true);
    });

    it("another pill or a tap outside brings it back", async () => {
      adding();
      title().focus();
      await openCalendar();
      expect(focused()).toBe(false);
      fireEvent.click(screen.getByTitle("Priority"));
      expect(focused()).toBe(true);
      fireEvent.click(screen.getByTitle("Priority"));
      await openCalendar();
      expect(focused()).toBe(false);
      fireEvent.click(document.querySelector(".pop-backdrop") as Element);
      expect(focused()).toBe(true);
    });

    it("going from the date's calendar to the deadline brings it back", async () => {
      adding();
      title().focus();
      await openCalendar();
      openDeadline();
      expect(document.querySelector(".cal-grid")).not.toBeNull();
      expect(focused()).toBe(true);
    });

    // iOS sends no click for a tap in the field that already has the cursor.
    it("tapping the focused title or description closes a picker, with no click", () => {
      adding();
      title().focus();
      fireEvent.click(screen.getByTitle("Priority"));
      fireEvent.pointerUp(title());
      expect(document.querySelector(".popover")).toBeNull();
      expect(focused()).toBe(true);

      desc().focus();
      fireEvent.click(screen.getByTitle("Priority"));
      fireEvent.pointerUp(desc());
      expect(document.querySelector(".popover")).toBeNull();
      expect(document.activeElement).toBe(desc());
    });

    it("typing in the title or description closes a picker and keeps what it chose", () => {
      adding();
      title().focus();
      openDeadline();
      fireEvent.click(day("12"));
      fireEvent.change(title(), { target: { value: "Typed" } });
      expect(document.querySelector(".popover")).toBeNull();
      expect(title().value).toBe("Typed");
      expect(screen.getByTitle("Deadline: the date it must be done by").textContent).toContain("12");

      fireEvent.click(screen.getByTitle("Priority"));
      fireEvent.change(desc(), { target: { value: "Notes" } });
      expect(document.querySelector(".popover")).toBeNull();
      expect(desc().value).toBe("Notes");
    });

    it("typing in a picker's own field leaves the picker open", () => {
      adding();
      fireEvent.click(screen.getByTitle("Labels"));
      fireEvent.change(screen.getByPlaceholderText("Find or add a label"), { target: { value: "er" } });
      expect(document.querySelector(".popover")).not.toBeNull();
    });

    it("tapping the description from the date's calendar stays there and keeps the day", async () => {
      adding();
      title().focus();
      await openCalendar();
      fireEvent.click(day("12"));
      desc().focus();
      fireEvent.pointerUp(desc());
      expect(document.querySelector(".popover")).toBeNull();
      expect(document.activeElement).toBe(desc());
      expect(screen.getByTitle("Date").textContent).toContain("12");
      // The next picker has no keyboard to give back.
      fireEvent.click(screen.getByTitle("Priority"));
      fireEvent.click(document.querySelector(".pop-backdrop") as Element);
      expect(document.activeElement).toBe(desc());
    });

    it("the title stays above a picker's backdrop, so one click closes it and types", () => {
      const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
      expect(css).toMatch(/\.editor \.title-wrap, \.editor \.desc \{ position: relative; z-index: 20; \}/);
    });
  });

  it("switches pills in one tap", () => {
    adding();
    fireEvent.click(screen.getByTitle("Priority"));
    expect(screen.getByText("Priority 1")).toBeTruthy();
    fireEvent.click(screen.getByTitle("Repeat"));
    expect(screen.queryByText("Priority 1")).toBeNull();
    expect(screen.getByText("Every day")).toBeTruthy();
  });

  it("holds the page still while it's open", async () => {
    adding();
    await vi.waitFor(() => expect(mockPageScrollHeld()).toBe(true));
    cleanup();
    await vi.waitFor(() => expect(mockPageScrollHeld()).toBe(false));
  });
});

it("highlights what quick add understood and fills its pills, with no row of its own", () => {
  const title = adding();
  type(title, "Call mom tomorrow p1");
  expect(marks()).toEqual(["hl hl-due-tomorrow:tomorrow", "hl hl-p1:p1"]);
  expect(screen.getByTitle("Date").textContent).toBe("Tomorrow");
  expect(screen.getByTitle("Priority").textContent).toBe("P1");
  expect(screen.getByTitle("Priority").className).toContain("pill-p1");
  expect(document.querySelector(".quick-preview")).toBeNull();
  type(title, "Call mom");
  expect(screen.getByTitle("Priority").textContent).toBe("Priority");
});

it("picking on a pill that a phrase filled replaces the phrase", () => {
  const title = adding();
  type(title, "Call mom p1");
  fireEvent.click(screen.getByTitle("Priority"));
  fireEvent.click(screen.getByText("Priority 2"));
  expect(title.value).toBe("Call mom");
  expect(screen.getByTitle("Priority").textContent).toBe("P2");
  cleanup();
});

it("can't add a phrase on its own", () => {
  const title = adding();
  type(title, "tomorrow");
  expect((screen.getByText("Add task", { selector: "button" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.keyDown(title, { key: "Enter" });
  expect(onSubmit).not.toHaveBeenCalled();
});

it("Enter adds once, resets, and keeps the title focused", () => {
  const title = adding();
  title.focus();
  type(title, "Water plants");
  fireEvent.keyDown(title, { key: "Enter" });
  fireEvent.keyDown(title, { key: "Enter" });
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onSubmit.mock.calls[0]?.[0].content).toBe("Water plants");
  expect(title.value).toBe("");
  expect(document.activeElement).toBe(title);
});

it("Backspace right after a highlight turns it plain", () => {
  const title = adding();
  type(title, "Call mom tomorrow p1");
  expect(backspaceAt(title, "Call mom tomorrow".length)).toBe(false);
  expect(marks()).toEqual(["hl hl-p1:p1"]);
  expect(title.value).toBe("Call mom tomorrow p1");
  // Nothing ends there now, so the next Backspace deletes as usual.
  expect(backspaceAt(title, "Call mom tomorrow".length)).toBe(true);
});

it("un-highlights after non-ASCII text", () => {
  const title = adding();
  type(title, "Café tomorrow 🍰");
  expect(marks()).toEqual(["hl hl-due-tomorrow:tomorrow"]);
  expect(backspaceAt(title, "Café tomorrow".length)).toBe(false);
  expect(marks()).toEqual([]);
});

it("a picked date replaces the typed one", () => {
  const title = adding();
  type(title, "call mom tomorrow");
  fireEvent.click(screen.getByTitle("Date"));
  fireEvent.click(screen.getByText("Next week"));
  expect(title.value).toBe("call mom");
  expect(screen.getByTitle("Date").textContent).toBe("Monday");
  fireEvent.keyDown(title, { key: "Enter" });
  expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ content: "call mom", date: "2026-11-02" });
});

it("orders the pills the same on desktop, and keeps Cancel there", () => {
  adding();
  const pills = pillTitles();
  expect(pills).toEqual(PILLS);
  expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  expect(document.querySelector("form.editor")?.className).not.toContain("on-keyboard");
});

it("says whether Cancel was clicked or pressed from the keyboard (#46)", () => {
  adding();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }), { detail: 1 });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }), { detail: 0 });
  expect(onCancel.mock.calls).toEqual([["pointer"], ["key"]]);
});

it("keeps the usual order on desktop when pills fill, and nothing slides", () => {
  // Each pill sits after the text of those before it, so places change as they fill.
  const animate = stubSlides((el) => {
    let left = 0;
    for (let e = el.previousElementSibling; e; e = e.previousElementSibling)
      left += (e.textContent ?? "").length * 8;
    return left;
  });
  try {
    const title = adding();
    type(title, "Call mom p2 #Home tomorrow every day");
    expect(pillTitles()).toEqual([...PILLS, "Streak"]);
    expect(animate).not.toHaveBeenCalled();
  } finally {
    unstubSlides();
  }
});

it("a repeat chosen in the date card with no date set uses today, and returns to the card", () => {
  adding();
  fireEvent.click(screen.getByTitle("Date"));
  fireEvent.click(screen.getByText("Pick a date and time"));
  const repeatRow = () =>
    within(document.querySelector(".scheduler") as HTMLElement).getByRole("button", { name: /^Repeat/ });
  expect(repeatRow().textContent).toContain("No repeat");
  fireEvent.click(repeatRow());
  fireEvent.click(screen.getByText("Every week on Friday"));
  expect(document.querySelector(".cal-grid")).not.toBeNull();
  expect(repeatRow().textContent).toContain("Every week on Friday");
  const ringed = [...document.querySelectorAll(".cal-day.repeat-day:not(.other)")].map((d) => d.textContent);
  expect(ringed).not.toContain("29");
  // A repeat always has a date: today, by default.
  expect(document.querySelector(".cal-day.selected")?.textContent).toBe("30");
  expect(screen.getByTitle("Date").textContent).toContain("Today");
});

it("the date card's Repeat row shows a repeat typed in the title", () => {
  adding();
  const title = document.querySelector(".title-input") as HTMLTextAreaElement;
  fireEvent.change(title, { target: { value: "Water plants every week" } });
  fireEvent.click(screen.getByTitle("Date"));
  fireEvent.click(screen.getByText("Pick a date and time"));
  const row = within(document.querySelector(".scheduler") as HTMLElement).getByRole("button", {
    name: /^Repeat/,
  });
  expect(row.textContent).not.toContain("No repeat");
  expect(row.textContent).toContain("Every week on Friday");
});

it("the Repeat pill still works on its own", () => {
  adding();
  fireEvent.click(screen.getByTitle("Repeat"));
  fireEvent.click(screen.getByText("Every day"));
  expect(document.querySelector(".popover")).toBeNull();
  expect(screen.getByTitle("Repeat").textContent).toContain("Every day");
});

it("Escape closes the popover first, then cancels", () => {
  const title = adding();
  fireEvent.click(screen.getByTitle("Priority"));
  expect(document.querySelector(".pop-backdrop")).not.toBeNull();
  fireEvent.keyDown(title, { key: "Escape" });
  expect(document.querySelector(".popover")).toBeNull();
  expect(onCancel).not.toHaveBeenCalled();
  fireEvent.keyDown(title, { key: "Escape" });
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onCancel).toHaveBeenCalledWith("key");
});

it("a picker open over the card takes Escape, and the card stays", () => {
  adding();
  fireEvent.click(screen.getByTitle("Priority"));
  fireEvent.keyDown(screen.getByText("Priority 1"), { key: "Escape" });
  expect(document.querySelector(".popover")).toBeNull();
  expect(onCancel).not.toHaveBeenCalled();
  expect(document.querySelector("form.editor")).not.toBeNull();
});

it("an Escape outside the form closes the open picker, then cancels the card", () => {
  adding();
  fireEvent.click(screen.getByTitle("Priority"));
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(document.querySelector(".popover")).toBeNull();
  expect(onCancel).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it("picks a priority and a project from the menus", () => {
  const title = adding();
  type(title, "x");
  fireEvent.click(screen.getByTitle("Priority"));
  fireEvent.click(screen.getByText("Priority 1"));
  expect(screen.getByTitle("Priority").textContent).toBe("P1");
  fireEvent.click(screen.getByTitle("Project / section"));
  fireEvent.click(screen.getByText("Chores"));
  expect(screen.getByTitle("Project / section").textContent).toBe("Home / Chores");
  fireEvent.keyDown(title, { key: "Enter" });
  expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
    priority: "1",
    project_id: "p-home",
    section_id: "s-chores",
  });
});
