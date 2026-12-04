// Settings' screen rules (crates/ui/src/settings.rs): the reminders switch's
// footer, the delivery note, an imported file's project name, and turning
// reminders on (which asks the system first).

/** The warning inside the Notifications card while the system blocks Keel's notifications. */
export function blockedWarning(ios: boolean): { title: string; body: string } {
  return {
    title: `Notifications are off for Keel in ${ios ? "iOS Settings" : "your system settings"}.`,
    body: "No reminders will arrive until you turn them on there.",
  };
}

/**
 * Whether the reminders switch shows on and their rows are live: the saved choice, unless the
 * system blocks notifications (the saved choice itself is left alone).
 */
export function remindersShown(saved: boolean, permission: string): boolean {
  return saved && permission !== "denied";
}

/**
 * The footer under "Task reminders": how they reach this device (`whenClosed`, null until
 * `reminders_when_closed` answers). Null means no footer. A block is the warning's job.
 */
export function remindersFoot(whenClosed: boolean | null): string | null {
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
