// A preference kept on this device only (localStorage), read and written so a
// private window or blocked storage never throws: a read gives null, a write
// is dropped and the choice holds for the session.

/** The saved value, or `null` when there is none or storage can't be read. */
export function devicePref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Saves `value` under `key`, quietly doing nothing when storage is blocked. */
export function saveDevicePref(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode: the choice still applies for this session.
  }
}
