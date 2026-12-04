import { afterEach, describe, expect, it, vi } from "vitest";
import { regionFirstDay } from "./locale";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubLocale(info: { firstDay: number } | undefined) {
  vi.stubGlobal(
    "Intl",
    Object.assign({}, Intl, {
      Locale: class {
        getWeekInfo() {
          return info;
        }
      },
    }),
  );
}

describe("regionFirstDay", () => {
  it("reports the locale's first day as it is", () => {
    for (const day of [7, 6, 1, 5]) {
      stubLocale({ firstDay: day });
      expect(regionFirstDay()).toBe(day);
    }
  });

  it("is Sunday without week info, as the Dioxus app read it", () => {
    stubLocale(undefined);
    expect(regionFirstDay()).toBe(7);
  });
});
