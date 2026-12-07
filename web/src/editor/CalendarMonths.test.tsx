// The scrolling calendar on its own: its repeat days and its read-only form.
// 2026-10-30, a Friday, is today.
import { render } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Repeats } from "../bindings";
import { loadCoreForTests } from "../test/wasm";
import { CalendarMonths } from "./CalendarMonths";

const TODAY = "2026-10-30";

beforeAll(() => {
  loadCoreForTests();
});

function calendar(repeats: Repeats | null, onDay?: (date: string) => void) {
  return render(
    <CalendarMonths
      years={[2026, 2027]}
      shown={[2026, 10]}
      weekdays={["M", "T", "W", "T", "F", "S", "S"]}
      touch={false}
      onShown={() => {}}
      start={1}
      today={TODAY}
      selected={null}
      repeats={repeats}
      bucketFill={false}
      {...(onDay === undefined ? {} : { onDay })}
    />,
  );
}

/** The dates (`YYYY-MM-DD` of each drawn cell's day) marked as repeat days, from the cells' data. */
const marked = () =>
  [...document.querySelectorAll<HTMLElement>(".cal-day.repeat-day")].map((d) => d.dataset["date"]);

describe("CalendarMonths", () => {
  it("marks a repeat's days only up to its end", () => {
    calendar({ rule: "Daily", from: "2026-10-31", until: "2026-11-02" }, vi.fn());
    expect(marked()).toEqual(["2026-10-31", "2026-11-01", "2026-11-02"]);
  });

  it("with no onDay its days are not buttons", () => {
    calendar({ rule: "Daily", from: null, until: null });
    expect(document.querySelectorAll(".cal-day").length).toBeGreaterThan(0);
    expect(document.querySelectorAll("button.cal-day")).toHaveLength(0);
  });

  it("with onDay a day picks its date", () => {
    const onDay = vi.fn();
    calendar(null, onDay);
    document.querySelector<HTMLElement>('.cal-day[data-date="2026-11-03"]')?.click();
    expect(onDay).toHaveBeenCalledWith("2026-11-03");
  });
});
