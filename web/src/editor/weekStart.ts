// The calendar's first column: this device's "Start week on" choice (Settings
// → Appearance), read through keel-core with what the region reports.
import { weekStartDay } from "../core";
import { devicePref, saveDevicePref } from "../shell/devicePref";
import { regionFirstDay } from "./locale";

const KEY = "week-start";

/** This device's choice (localStorage `week-start`), `null` when none is saved. */
export const savedWeekStart = (): string | null => devicePref(KEY);

/** Remembers this device's choice. */
export const saveWeekStart = (value: string): void => saveDevicePref(KEY, value);

/** The first column, 1 (Monday) … 7 (Sunday), as `monthView` takes it. */
export function calendarWeekStart(): number {
  return weekStartDay(savedWeekStart(), regionFirstDay());
}
