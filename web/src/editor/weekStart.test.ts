import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { loadCoreForTests } from "../test/wasm";
import { calendarWeekStart, savedWeekStart, saveWeekStart } from "./weekStart";

beforeAll(loadCoreForTests);
afterEach(() => {
  localStorage.removeItem("week-start");
  vi.restoreAllMocks();
});

describe("week start", () => {
  it("is Monday with nothing saved, whatever the region", () => {
    expect(savedWeekStart()).toBeNull();
    expect(calendarWeekStart()).toBe(1);
  });

  it("follows what this device saved", () => {
    saveWeekStart("sunday");
    expect(savedWeekStart()).toBe("sunday");
    expect(calendarWeekStart()).toBe(7);
    saveWeekStart("saturday");
    expect(calendarWeekStart()).toBe(6);
  });

  it("falls back to Monday when storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => saveWeekStart("sunday")).not.toThrow();
    expect(savedWeekStart()).toBeNull();
    expect(calendarWeekStart()).toBe(1);
  });
});
