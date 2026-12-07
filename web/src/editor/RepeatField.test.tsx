// The Repeat menu's typed field: it reads the text live and sets it on Enter
// or a tap on the reading. 2026-10-30, a Friday, is today.
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Repeats } from "../bindings";
import { readRepeat } from "../core";
import { loadCoreForTests } from "../test/wasm";
import { DatePicker } from "./DatePicker";
import { Menu } from "./Menu";
import type { Pop } from "./pop";
import { RepeatField, type TypedRepeat } from "./RepeatField";

const TODAY = "2026-10-30";

beforeAll(() => {
  loadCoreForTests();
});

const typedRepeat = (onSubmit: (text: string) => void, current: Repeats | null = null): TypedRepeat => ({
  read: (text) => readRepeat(text, "", TODAY),
  onSubmit,
  current,
  today: TODAY,
});

const DAILY: Repeats = { rule: "Daily", from: TODAY, until: null };

const field = () => screen.getByRole("textbox", { name: "Type a repeat" }) as HTMLInputElement;
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const reading = () => document.querySelector(".menu-reading") as HTMLButtonElement | null;

export function RepeatMenuHost({
  onSubmit,
  current = null,
}: {
  onSubmit: (text: string) => void;
  current?: Repeats | null;
}) {
  const [open, setOpen] = useState<Pop>(null);
  return (
    <Menu
      id="repeat"
      title="Repeat"
      icon={null}
      text="Repeat"
      items={[
        { value: "none", label: "No repeat" },
        { value: "daily", label: "Every day" },
      ]}
      selected="none"
      open={open}
      setOpen={setOpen}
      onSelect={() => {}}
      typed={typedRepeat(onSubmit, current)}
    />
  );
}

export function PlainMenuHost() {
  const [open, setOpen] = useState<Pop>(null);
  return (
    <Menu
      id="priority"
      title="Priority"
      icon={null}
      text="P"
      items={[]}
      selected=""
      open={open}
      setOpen={setOpen}
      onSelect={() => {}}
    />
  );
}

export function TypedDateHost({ onSubmit }: { onSubmit: (text: string) => void }) {
  const [open, setOpen] = useState<Pop>(null);
  return (
    <DatePicker
      date=""
      time=""
      text="Date"
      bucket={null}
      repeats={null}
      today={TODAY}
      open={open}
      setOpen={setOpen}
      onChange={() => {}}
      repeat={{
        items: [{ value: "none", label: "Does not repeat" }],
        selected: "none",
        text: "Does not repeat",
        onSelect: () => {},
        typed: typedRepeat(onSubmit),
      }}
    />
  );
}

describe("RepeatField", () => {
  it("shows nothing under an empty field", () => {
    render(<RepeatField typed={typedRepeat(vi.fn())} onDone={vi.fn()} />);
    expect(field().value).toBe("");
    expect(reading()).toBeNull();
  });

  it("reads the text as it's typed", () => {
    render(<RepeatField typed={typedRepeat(vi.fn())} onDone={vi.fn()} />);
    type("every 3 tuesdays");
    expect(reading()?.textContent).toContain("Every 3 weeks on Tue");
    expect(reading()?.disabled).toBe(false);
  });

  it("says when the text isn't a repeat, and can't be set", () => {
    const onSubmit = vi.fn();
    render(<RepeatField typed={typedRepeat(onSubmit)} onDone={vi.fn()} />);
    type("whenever");
    expect(reading()?.textContent).toContain("Not a repeat");
    expect(reading()?.disabled).toBe(true);
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sets the text on Enter or a tap on the reading", () => {
    const onSubmit = vi.fn();
    const onDone = vi.fn();
    render(<RepeatField typed={typedRepeat(onSubmit)} onDone={onDone} />);
    type("every other friday");
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("every other friday");
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent.click(reading() as HTMLButtonElement);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("isn't focused when it appears, so the keyboard waits for a tap", () => {
    render(<RepeatField typed={typedRepeat(vi.fn())} onDone={vi.fn()} />);
    expect(document.activeElement).not.toBe(field());
  });
});

describe("a Menu with a typed field", () => {
  it("puts the field above the presets", () => {
    render(<RepeatMenuHost onSubmit={vi.fn()} />);
    fireEvent.click(screen.getByTitle("Repeat"));
    const menu = document.querySelector(".popover.menu") as HTMLElement;
    expect(menu.firstElementChild?.classList.contains("menu-typed")).toBe(true);
    expect(screen.getByText("Every day")).not.toBeNull();
  });

  it("closes once a typed repeat is set", () => {
    const onSubmit = vi.fn();
    render(<RepeatMenuHost onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTitle("Repeat"));
    type("every 2 weeks");
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("every 2 weeks");
    expect(document.querySelector(".popover.menu")).toBeNull();
  });

  it("a menu without one has no field", () => {
    render(<PlainMenuHost />);
    fireEvent.click(screen.getByTitle("Priority"));
    expect(document.querySelector(".menu-typed")).toBeNull();
  });
});

describe("the Repeat menu's next dates", () => {
  const dates = () => [...document.querySelectorAll(".repeat-date")].map((d) => d.textContent);
  const calendarButton = () => screen.queryByRole("button", { name: "Show on calendar" });
  const open = () => fireEvent.click(screen.getByTitle("Repeat"));

  it("lists the task's next days under the field, before the choices", () => {
    render(<RepeatMenuHost onSubmit={vi.fn()} current={DAILY} />);
    open();
    expect(dates()).toEqual(["Fri 30 Oct", "Sat 31 Oct", "Sun 1 Nov", "Mon 2 Nov"]);
    const menu = document.querySelector(".popover.menu") as HTMLElement;
    const strip = menu.querySelector(".repeat-dates") as HTMLElement;
    expect(strip.previousElementSibling?.classList.contains("menu-typed")).toBe(true);
    expect(document.querySelector(".repeat-preview")).toBeNull();
  });

  it("shows the strip and the calendar button before there's a repeat", () => {
    render(<RepeatMenuHost onSubmit={vi.fn()} />);
    open();
    expect(dates()).toEqual([]);
    expect(document.querySelector(".repeat-dates")?.textContent).toContain("No repeat yet");
    expect(calendarButton()).not.toBeNull();
    type("every monday");
    expect(dates()).toEqual(["Mon 2 Nov", "Mon 9 Nov", "Mon 16 Nov", "Mon 23 Nov"]);
    type("every blorp");
    expect(dates()).toEqual([]);
    expect(document.querySelector(".repeat-dates")?.textContent).toContain("No repeat yet");
  });

  it("opens a plain month before there's a repeat", () => {
    render(<RepeatMenuHost onSubmit={vi.fn()} />);
    open();
    fireEvent.click(calendarButton() as HTMLElement);
    expect(document.querySelector(".repeat-preview")).not.toBeNull();
    expect(document.querySelectorAll(".repeat-preview .cal-day.repeat-day")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /No repeat yet/ }));
    expect(screen.getByText("Every day")).not.toBeNull();
  });

  it("follows the typed repeat, and goes back to the task's once the field is cleared", () => {
    render(<RepeatMenuHost onSubmit={vi.fn()} current={DAILY} />);
    open();
    type("every monday");
    expect(dates()[0]).toBe("Mon 2 Nov");
    type("");
    expect(dates()[0]).toBe("Fri 30 Oct");
  });

  it("fades the strip on a side where days run past it, like the add card's pills", () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(320);
    render(<RepeatMenuHost onSubmit={vi.fn()} current={DAILY} />);
    open();
    const fade = document.querySelector(".repeat-dates-fade") as HTMLElement;
    expect(fade.className).toContain("pills-run-on");
    expect(fade.className).not.toContain("pills-run-back");
    const list = fade.querySelector(".repeat-dates-list") as HTMLElement;
    list.scrollLeft = 120;
    fireEvent.scroll(list);
    expect(fade.className).toContain("pills-run-back");
    expect(fade.className).not.toContain("pills-run-on");
    vi.restoreAllMocks();
  });

  it("says so when the repeat has no days left", () => {
    render(
      <RepeatMenuHost onSubmit={vi.fn()} current={{ rule: "Daily", from: null, until: "2026-10-01" }} />,
    );
    open();
    expect(dates()).toEqual([]);
    expect(document.querySelector(".repeat-dates")?.textContent).toContain("No days left");
  });

  it("opens the calendar in place of the choices, and Back brings them back as they were", () => {
    render(<RepeatMenuHost onSubmit={vi.fn()} current={DAILY} />);
    open();
    type("every monday");
    fireEvent.click(calendarButton() as HTMLElement);
    expect(document.querySelector(".repeat-preview")).not.toBeNull();
    expect(screen.queryByText("Every day")).toBeNull();
    expect(document.querySelectorAll(".repeat-preview .cal-day.repeat-day").length).toBeGreaterThan(0);
    const back = screen.getByRole("button", { name: /Every Mon/ });
    fireEvent.click(back);
    expect(document.querySelector(".repeat-preview")).toBeNull();
    expect(field().value).toBe("every monday");
    expect(screen.getByText("Every day")).not.toBeNull();
  });
});

describe("the date card's Repeat step", () => {
  it("has the next dates and the calendar step too", () => {
    render(<TypedDateHost onSubmit={vi.fn()} />);
    fireEvent.click(screen.getByTitle("Date"));
    fireEvent.click(screen.getByText("Pick a date and time"));
    fireEvent.click(screen.getByRole("button", { name: /^Repeat/ }));
    type("every monday");
    expect(document.querySelector(".sched-quick .repeat-dates")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show on calendar" }));
    expect(document.querySelector(".sched-quick .repeat-preview")).not.toBeNull();
    expect(screen.queryByText("Back to date")).toBeNull();
  });

  it("has the field too, and goes back to the card once it's set", () => {
    const onSubmit = vi.fn();
    render(<TypedDateHost onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTitle("Date"));
    fireEvent.click(screen.getByText("Pick a date and time"));
    fireEvent.click(screen.getByRole("button", { name: /^Repeat/ }));
    type("every 3 tuesdays");
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("every 3 tuesdays");
    expect(document.querySelector(".cal-grid")).not.toBeNull();
  });
});
