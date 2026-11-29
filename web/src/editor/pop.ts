// Which popover an editor has open: one at a time. The editor owns it and
// draws a transparent backdrop that closes it.
export type Pop =
  | "date"
  | "deadline"
  | "reminders"
  | "priority"
  | "repeat"
  | "location"
  | "labels"
  // The Streak pill's goal, while adding a task.
  | "streak-goal"
  // The task view's streak: from its row, from the •••, or on the keyboard.
  | "streak-row"
  | "streak-more"
  | "streak-keyboard"
  // Settings' reminder menus.
  | "offset"
  | "allday"
  | "summary"
  // Settings' "Start week on".
  | "week-start"
  // Settings' ⓘ beside "Tasks without a time".
  | "allday-info"
  | null;

/** The field pickers (the task view draws these as sheets on the phone; the streak's stay popovers). */
export const FIELD_PICKERS: ReadonlySet<Pop> = new Set<Pop>([
  "date",
  "deadline",
  "reminders",
  "priority",
  "repeat",
  "location",
  "labels",
]);

/** What every picker takes to open and close itself. */
export type PopProps = { open: Pop; setOpen: (p: Pop) => void };

export const cx = (...classes: Array<string | false | null | undefined>): string =>
  classes.filter(Boolean).join(" ");

/**
 * How a picker's button looks outside the editor's chip row: the task view's
 * field rows and dotted "+ …" pills (crates/ui/src/pickers.rs `Face`). The
 * popover is the same.
 */
export type Face = {
  /** The button's classes, in place of the chip's. */
  className: string;
  /** The button's text, in place of the chip's. */
  text: string;
  /** Shows the picker's icon before the text. */
  icon: boolean;
};

/** The Deadline pill's tooltip, which also names it. */
export const DEADLINE_TITLE = "Deadline: the date it must be done by";
