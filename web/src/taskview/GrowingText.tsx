// A text field that grows with its text: a textarea over a mirror
// (crates/ui/src/task_view/view.rs `GrowingText`). Leaving it commits.
// Enter leaves the field (the keyboard goes), and line breaks are typed as spaces.
import { type KeyboardEvent, type RefObject, useRef } from "react";
import type { Label, TitleSegment } from "../bindings";
import { log } from "../diag";
import { caretOf, highlightEndsAt, markClass, markStyle, mirrorEnd } from "../editor/titleMarks";
import { typedText } from "./drafts";

export function GrowingText({
  className,
  value,
  placeholder,
  segments,
  labels = [],
  onUnhighlight,
  onCaret,
  onKey,
  fieldRef,
  onInput,
  onCommit,
}: {
  className: "tv-title";
  value: string;
  placeholder: string;
  /** The phrases quick add recognized, painted behind the text. */
  segments?: TitleSegment[];
  /** For a label phrase's color. */
  labels?: Label[];
  /** Backspace right after a highlight turns it back into text. */
  onUnhighlight?: (caret: number) => void;
  /** The caret as it moves; `null` with a selection or without focus. */
  onCaret?: (caret: number | null) => void;
  /** First look at a key; true takes it (the suggestion list's). */
  onKey?: (e: KeyboardEvent<HTMLTextAreaElement>) => boolean;
  /** The textarea, for a caller that moves its caret. */
  fieldRef?: RefObject<HTMLTextAreaElement | null>;
  onInput: (text: string) => void;
  onCommit: () => void;
}) {
  const own = useRef<HTMLTextAreaElement>(null);
  const field = fieldRef ?? own;
  // Enter: the blur that follows commits. A field that isn't focused has no
  // blur coming, so it commits now.
  const leave = () => {
    const el = field.current;
    if (el !== null && el === document.activeElement) el.blur();
    else onCommit();
  };
  return (
    <div className={`tv-grow ${className}`}>
      <div className="tv-grow-mirror" aria-hidden="true">
        {value + mirrorEnd(value)}
      </div>
      {segments !== undefined ? (
        <div className="tv-grow-marks" aria-hidden="true">
          {segments.map((s, i) =>
            s.kind === null ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional pieces of one string.
              <span key={i}>{s.text}</span>
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional pieces of one string.
              <mark key={i} className={markClass(s)} style={markStyle(s, labels)}>
                {s.text}
              </mark>
            ),
          )}
          {mirrorEnd(value)}
        </div>
      ) : null}
      <textarea
        ref={field}
        rows={1}
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          const { text, enter } = typedText(e.target.value);
          onInput(text);
          onCaret?.(caretOf(e.target));
          if (enter) {
            log(`${className}: newline typed`);
            leave();
          }
        }}
        onSelect={(e) => onCaret?.(caretOf(e.currentTarget))}
        onKeyDown={(e) => {
          if (onKey?.(e)) return;
          if (e.key === "Enter") {
            log(`${className}: Enter keydown`);
            e.preventDefault();
            leave();
            return;
          }
          const ta = e.currentTarget;
          if (
            e.key === "Backspace" &&
            segments !== undefined &&
            onUnhighlight &&
            ta.selectionStart === ta.selectionEnd
          ) {
            if (highlightEndsAt(segments, ta.selectionStart)) {
              e.preventDefault();
              onUnhighlight(ta.selectionStart);
            }
          }
        }}
        onBlur={() => {
          onCaret?.(null);
          onCommit();
        }}
      />
    </div>
  );
}
