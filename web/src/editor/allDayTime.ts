// The all-day reminder time (`HH:MM…`, `null` when off) that a task with no
// time counts its reminders back from. The setting is read once, on first use,
// and Settings tells this store when it saves a change. The rule for what the
// editor shows with it is keel-core's (`EditorView.all_day_time`).
import { useEffect, useSyncExternalStore } from "react";
import { defaultAllDayTime } from "../core";
import { invoke } from "../ipc/invoke";

/** `undefined` until it's read. */
let time: string | null | undefined;
let started = false;
const listeners = new Set<() => void>();

function set(next: string | null) {
  time = next;
  for (const l of listeners) l();
}

function start() {
  if (started) return;
  started = true;
  invoke("get_reminder_settings", {}).then(
    (s) => {
      // A save from Settings that landed first is newer than this read.
      if (time === undefined) set(s.all_day_time);
    },
    // Unread, it's taken as the default rather than as off.
    () => {
      if (time === undefined) set(defaultAllDayTime() ?? null);
    },
  );
}

/** Settings saved a new all-day time. */
export function setAllDayTime(next: string | null) {
  started = true;
  set(next);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The all-day time, `null` when off, `undefined` until it's read. */
export function useAllDayTime(): string | null | undefined {
  useEffect(start, []);
  return useSyncExternalStore(subscribe, () => time);
}

/** Tests only: forgets what was read. */
export function resetAllDayTimeForTest() {
  time = undefined;
  started = false;
  listeners.clear();
}
