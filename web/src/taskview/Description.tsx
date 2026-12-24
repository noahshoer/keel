// The task view's description: a rich text field (`RichText`), so it reads the
// same edited or not. With a link in it, it's drawn formatted over the field
// until it's tapped: there the link opens, and in the field it's as typed. The
// field stays underneath, out of sight, so Tab and VoiceOver reach it and a tap
// can focus it at once (iOS raises the keyboard only for a focus inside the tap).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { markdownForEditing, readMarkdown } from "../core";
import { MarkdownText } from "../markdown/MarkdownText";
import { RichText } from "../markdown/RichText";
import { placeCaret } from "../markdown/richDom";
import { editingPoint, sourceAt } from "../markdown/sourceAt";

export function Description({
  value,
  autoFocus,
  onInput,
  onCommit,
}: {
  value: string;
  /** Focus on mount. A tap that opens the field renders it in `flushSync`, so this lands inside the tap and iOS raises the keyboard. */
  autoFocus: boolean;
  onInput: (text: string) => void;
  onCommit: () => void;
}) {
  const field = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const markdown = useMemo(() => readMarkdown(value), [value]);
  const reading = !editing && markdown.lines.some((l) => l.runs.some((r) => r.link !== null));

  // biome-ignore lint/correctness/useExhaustiveDependencies: focuses once, when the field appears.
  useLayoutEffect(() => {
    if (autoFocus) field.current?.focus();
  }, []);

  // Whether a finger or the mouse button is down.
  const pressed = useRef(false);
  useEffect(() => {
    if (!editing) return;
    const down = () => {
      pressed.current = true;
    };
    const up = () => {
      pressed.current = false;
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    return () => {
      up();
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
    };
  }, [editing]);

  // The formatted text can be shorter or taller, which moves what's below. When
  // a press outside is what took the focus, that waits until its click has
  // landed, or it would land on something else.
  const stopEditing = () => {
    const stop = () =>
      setTimeout(() => {
        if (document.activeElement !== field.current) setEditing(false);
      }, 0);
    if (!pressed.current) {
      stop();
      return;
    }
    const released = () => {
      document.removeEventListener("pointerup", released, true);
      document.removeEventListener("pointercancel", released, true);
      stop();
    };
    document.addEventListener("pointerup", released, true);
    document.addEventListener("pointercancel", released, true);
  };

  const edit = (x: number, y: number) => {
    const caret = editingPoint(markdownForEditing(value), sourceAt(x, y) ?? value.length);
    flushSync(() => setEditing(true));
    const root = field.current;
    if (root === null) return;
    root.focus();
    placeCaret(root, caret);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only watches the field's focus.
    <div
      className={reading ? "tv-desc-box reading" : "tv-desc-box"}
      onFocus={(e) => {
        if ((e.target as Element) === field.current) setEditing(true);
      }}
      onBlur={(e) => {
        if ((e.target as Element) === field.current) stopEditing();
      }}
    >
      {reading ? (
        // biome-ignore lint/a11y/useKeyWithClickEvents: the field under it takes the keyboard.
        // biome-ignore lint/a11y/noStaticElementInteractions: as above.
        <div
          className="tv-desc tv-desc-read"
          onClick={(e) => {
            // A link opens, and text selected with the mouse stays selected.
            if ((e.target as Element).closest("a")) return;
            if (window.getSelection()?.isCollapsed === false) return;
            edit(e.clientX, e.clientY);
          }}
        >
          <MarkdownText markdown={markdown} />
        </div>
      ) : null}
      <RichText
        className="tv-desc"
        value={value}
        placeholder="Description"
        fieldRef={field}
        onInput={onInput}
        onBlur={onCommit}
      />
    </div>
  );
}
