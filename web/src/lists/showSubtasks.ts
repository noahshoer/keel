// Whether lists show sub-tasks under their parents, or only the parent with its
// "2 of 5" count (the default). A per-device preference, like the completion mark,
// kept through shell/devicePref.ts.
import { createContext } from "react";
import { devicePref, saveDevicePref } from "../shell/devicePref";

/** This device's choice (localStorage `show-subtasks`); off by default. */
export function savedShowSubtasks(): boolean {
  return devicePref("show-subtasks") === "1";
}

/** Remembers this device's choice. */
export function saveShowSubtasks(on: boolean): void {
  saveDevicePref("show-subtasks", on ? "1" : "0");
}

/** The choice (App provides the saved one) and how Settings changes it. */
export const ShowSubtasksContext = createContext<{ show: boolean; setShow: (on: boolean) => void }>({
  show: false,
  setShow: () => {},
});
