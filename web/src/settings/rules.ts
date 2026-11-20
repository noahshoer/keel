// Settings' screen rules (crates/ui/src/settings.rs): the reminders switch's
// footer, the delivery note, an imported file's project name, and turning
// reminders on (which asks the system first).

/** The warning when turning reminders on finds them blocked. */
export const BLOCKED =
  "Notifications are blocked. Allow them for Keel in your system settings, then try again.";

/** The switch's footer while the system blocks Keel's notifications. */
export const BLOCKED_FOOT = "Notifications are blocked for Keel in your system settings.";

/**
 * The footer under "Task reminders": that the system blocks them, or how they reach this
 * device (`whenClosed`, null until `reminders_when_closed` answers). Null means no footer.
 */
export function remindersFoot(permission: string, whenClosed: boolean | null): string | null {
  if (permission === "denied") return BLOCKED_FOOT;
  return whenClosed === null ? null : deliveryNote(whenClosed);
}

/**
 * How reminders reach this device: the OS holds them on iPhone; the desktop
 * app shows them itself.
 */
export function deliveryNote(whenClosed: boolean): string {
  return whenClosed
    ? "Reminders arrive even when Keel is closed."
    : "Reminders appear while Keel is open on this computer.";
}

/** The project an imported file becomes: its name without the path or trailing `.csv`s (as Dioxus). */
export function projectNameOf(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() ?? fileName;
  return base.replace(/(\.csv)+$/, "").replace(/(\.CSV)+$/, "");
}

/**
 * Turning reminders on: asks the system unless already granted (a failed
 * request counts as denied). `granted` says whether to save them on.
 */
export async function turnOn(
  permission: string,
  request: () => Promise<string>,
): Promise<{ permission: string; granted: boolean }> {
  const state = permission === "granted" ? "granted" : await request().catch(() => "denied");
  return { permission: state, granted: state === "granted" };
}
