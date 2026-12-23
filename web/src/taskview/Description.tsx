// The task view's description: formatted while it's read, the text as typed
// while it's edited. The field is always there, out of sight under the
// formatted text, so Tab and VoiceOver reach it and a tap can focus it at once
// (iOS raises the keyboard only for a focus inside the tap). A description
// without formatting is just the field.
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { readMarkdown } from "../core";
import { MarkdownText } from "../markdown/MarkdownText";
import { sourceAt } from "../markdown/sourceAt";
import { GrowingText } from "./GrowingText";

export function Description({
  value,
  autoFocus,
  onInput,
  onCommit,
}: {
  value: string;
  autoFocus: boolean;
  onInput: (text: string) => void;
  onCommit: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [editing, setEditing] = useState(false);
  const markdown = useMemo(() => readMarkdown(value), [value]);
  const reading = !editing && markdown.formatted;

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
    const caret = sourceAt(x, y) ?? value.length;
    flushSync(() => setEditing(true));
    field.current?.focus();
    field.current?.setSelectionRange(caret, caret);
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
      <GrowingText
        className="tv-desc"
        value={value}
        placeholder="Description"
        multiline
        autoFocus={autoFocus}
        fieldRef={field}
        onInput={onInput}
        onCommit={onCommit}
      />
    </div>
  );
}
