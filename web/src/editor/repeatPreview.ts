// Which repeat the Repeat menu's calendar shows. keel-core reads the text and
// says which days a repeat lands on; this only chooses between the two.
import type { Repeats } from "../bindings";
import type { TypedRepeat } from "./RepeatField";

/** The typed repeat's days while `text` reads as one, else the task's own (`current`). */
export function previewRepeats(
  text: string,
  read: TypedRepeat["read"],
  current: Repeats | null,
): Repeats | null {
  if (text.trim() === "") return current;
  return read(text)?.days ?? current;
}
