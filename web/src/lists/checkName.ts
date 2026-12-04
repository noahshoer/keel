// What VoiceOver calls a check circle: what tapping it does, and to which task.
// Every circle (list rows, completed rows, the task view and its sub-tasks)
// spreads `checkLabels`, so its tooltip is its name and never reads as a second,
// different hint. `done` is whatever the caller already draws the circle from.

/** "Complete Pack the bag", or "Reopen Pack the bag" once it's done. */
export function checkName(title: string, done: boolean): string {
  const verb = done ? "Reopen" : "Complete";
  return `${verb} ${title.trim() === "" ? "task" : title}`;
}

/** A circle's `title` and `aria-label`, both its name; spread onto the button. */
export function checkLabels(title: string, done: boolean): { title: string; "aria-label": string } {
  const name = checkName(title, done);
  return { title: name, "aria-label": name };
}
