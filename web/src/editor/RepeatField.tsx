// The Repeat menu's typed field (issue #8): any repeat quick add reads
// ("every 3 tuesdays until dec 31"). The row under it shows what keel-core
// reads, live; Enter or a tap on it sets the repeat. Not focused on open, so
// on the phone the keyboard waits for a tap on the field.
import { useState } from "react";
import type { RepeatReading, Repeats } from "../bindings";
import { RepeatSmallIcon } from "../shell/icons";

export type TypedRepeat = {
  /** What keel-core reads the text as, or null when it isn't a repeat. */
  read: (text: string) => RepeatReading | null;
  onSubmit: (text: string) => void;
  /** The task's own repeat days, for the calendar while nothing typed reads. */
  current: Repeats | null;
  /** The task's streak switch; without it (the add card, which has its own pill) none shows. */
  streak?: { on: boolean; onToggle: () => void } | undefined;
  today: string;
};

export function RepeatField({
  typed,
  onDone,
  onText,
  initialText,
}: {
  typed: TypedRepeat;
  onDone: () => void;
  /** Each change of the text, for the next days and the calendar. */
  onText?: (text: string) => void;
  /** The text it opens with (back from the calendar). */
  initialText?: string;
}) {
  const [text, setText] = useState(initialText ?? "");
  const reading = text.trim() === "" ? null : (typed.read(text)?.text ?? null);
  const submit = () => {
    if (reading === null) return;
    typed.onSubmit(text);
    onDone();
  };
  return (
    <div className="menu-typed">
      <label className="menu-typed-field">
        <span className="menu-icon menu-typed-icon">
          <RepeatSmallIcon />
        </span>
        <input
          type="text"
          className="menu-typed-input"
          aria-label="Type a repeat"
          placeholder="Type a repeat, e.g. every 3 tuesdays"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onText?.(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
      </label>
      {text.trim() !== "" ? (
        <button type="button" className="menu-item menu-reading" disabled={reading === null} onClick={submit}>
          <span className="menu-label">{reading ?? "Not a repeat yet"}</span>
        </button>
      ) : null}
    </div>
  );
}
