// The field a description is edited in: rich text, so iOS offers its own Bold
// and Italic (a textarea never gets them), stored as Markdown. Bold, italics
// and bullets show as such, and marks typed by hand turn into them; a link
// stays as typed, so its address can be changed.
//
// The browser edits within a line (typing, autocorrect, dictation, Bold and
// Italic). What crosses lines or makes them (Enter, joining, pasting, bullets)
// is done here on the lines and drawn again, as browsers disagree on those.
import { type KeyboardEvent, type RefObject, useLayoutEffect, useRef } from "react";
import type { MarkdownLine } from "../bindings";
import { markdownForEditing, typedMarks, writeMarkdown } from "../core";
import { drawLines, placeCaret, readLines, selectionIn } from "./richDom";
import {
  backspaceAtStart,
  type Edited,
  enter,
  lineText,
  type Point,
  replace,
  toggleBullets,
} from "./richLines";

/** Formatting Markdown has no marks for (underline, colors, sizes), kept out. */
const keepsFormat = (type: string) => type === "formatBold" || type === "formatItalic";

/** Steps kept for Undo. */
const UNDO_STEPS = 100;

export function RichText({
  className,
  value,
  placeholder,
  fieldRef,
  onInput,
  onKeyDown,
  onBlur,
}: {
  className: string;
  /** The description as stored. */
  value: string;
  placeholder: string;
  fieldRef?: RefObject<HTMLDivElement | null>;
  onInput: (description: string) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  onBlur?: () => void;
}) {
  const own = useRef<HTMLDivElement>(null);
  const field = fieldRef ?? own;
  // What the field holds, as stored; another value coming in is drawn.
  const held = useRef<string | null>(null);
  const undo = useRef<{ past: Edited[]; future: Edited[] }>({ past: [], future: [] });
  const send = useRef(onInput);
  send.current = onInput;

  useLayoutEffect(() => {
    const root = field.current;
    if (root === null || value === held.current) return;
    held.current = value;
    undo.current = { past: [], future: [] };
    const lines = markdownForEditing(value);
    const focused = document.activeElement === root;
    drawLines(root, lines);
    if (focused) placeCaret(root, { line: lines.length - 1, offset: lineText(lines.at(-1)).length });
  }, [value, field]);

  useLayoutEffect(() => {
    const root = field.current;
    if (root === null) return;
    const now = (): Edited => ({
      lines: readLines(root),
      caret: selectionIn(root)?.to ?? { line: 0, offset: 0 },
    });
    const remember = () => {
      const { past } = undo.current;
      past.push(now());
      if (past.length > UNDO_STEPS) past.shift();
      undo.current.future = [];
    };
    const report = (lines: MarkdownLine[]) => {
      const text = writeMarkdown(lines);
      if (text === held.current) return;
      held.current = text;
      send.current(text);
    };
    const show = (edited: Edited) => {
      drawLines(root, edited.lines);
      placeCaret(root, edited.caret);
      report(edited.lines);
    };
    const step = (from: "past" | "future", to: "past" | "future") => {
      const back = undo.current[from].pop();
      if (back === undefined) return;
      undo.current[to].push(now());
      show(back);
    };
    const paste = (text: string) => {
      const at = selectionIn(root);
      if (at === null || text === "") return;
      remember();
      show(replace(readLines(root), at.from, at.to, markdownForEditing(text.replace(/\r\n?/g, "\n"))));
    };

    const onBeforeInput = (e: InputEvent) => {
      const type = e.inputType;
      if (type === "historyUndo" || type === "historyRedo") {
        e.preventDefault();
        if (type === "historyUndo") step("past", "future");
        else step("future", "past");
        return;
      }
      if (type.startsWith("format") && !keepsFormat(type)) {
        e.preventDefault();
        return;
      }
      const at = selectionIn(root);
      if (at === null || e.isComposing) return;
      const oneLine = at.from.line === at.to.line;
      const instead = (edited: Edited | null) => {
        e.preventDefault();
        if (edited === null) return;
        remember();
        show(edited);
      };
      if (type === "insertParagraph" || type === "insertLineBreak") {
        const lines = readLines(root);
        // Marks typed at the line's end are finished by Enter too.
        const settled = at.collapsed ? settle(lines, at.to) : null;
        const from = settled?.caret ?? at.from;
        instead(enter(settled?.lines ?? lines, from, at.collapsed ? from : at.to));
      } else if (type === "insertUnorderedList" || type === "insertOrderedList") {
        instead({ lines: toggleBullets(readLines(root), at.from.line, at.to.line), caret: at.to });
      } else if (type.startsWith("delete") && type !== "deleteByCut" && !oneLine) {
        instead(replace(readLines(root), at.from, at.to, []));
      } else if (
        type.startsWith("delete") &&
        type.endsWith("Backward") &&
        at.collapsed &&
        at.to.offset === 0
      ) {
        instead(backspaceAtStart(readLines(root), at.to.line));
      } else if (type === "insertText" && !oneLine && e.data !== null) {
        instead(replace(readLines(root), at.from, at.to, markdownForEditing(e.data)));
      } else if (type !== "insertText" || !at.collapsed || e.data === " ") {
        // Undo goes back a word at a time.
        remember();
      }
    };
    const onEdited = (e: Event) => {
      const input = e as InputEvent;
      const lines = readLines(root);
      // A mark may be the first of two (`**`), so marks wait for what comes after them.
      const typed = input.inputType === "insertText" && !input.isComposing && !/[*_]$/.test(input.data ?? "");
      const caret = typed ? selectionIn(root)?.to : undefined;
      const settled = caret === undefined ? null : settle(lines, caret);
      if (settled !== null) show(settled);
      else {
        // An emptied field goes back to its placeholder.
        if (lines.length === 1 && lines[0]?.bullet === null && lineText(lines[0]) === "")
          root.replaceChildren();
        report(lines);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      paste(e.clipboardData?.getData("text/plain") ?? "");
    };
    const noDrop = (e: Event) => e.preventDefault();
    // The browser's own undo doesn't know the lines drawn here.
    const onUndoKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) step("future", "past");
      else step("past", "future");
    };
    root.addEventListener("beforeinput", onBeforeInput);
    root.addEventListener("input", onEdited);
    root.addEventListener("paste", onPaste);
    root.addEventListener("drop", noDrop);
    root.addEventListener("keydown", onUndoKey);
    return () => {
      root.removeEventListener("beforeinput", onBeforeInput);
      root.removeEventListener("input", onEdited);
      root.removeEventListener("paste", onPaste);
      root.removeEventListener("drop", noDrop);
      root.removeEventListener("keydown", onUndoKey);
    };
  }, [field]);

  return (
    // biome-ignore lint/a11y/useSemanticElements: a textarea can't hold formatting.
    <div
      ref={field}
      className={`rich ${className}`}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      tabIndex={0}
      aria-multiline="true"
      aria-label={placeholder}
      data-placeholder={placeholder}
      onKeyDown={onKeyDown}
      onBlur={() => {
        // Marks finished as the field is left show from now on.
        const root = field.current;
        if (root !== null && held.current !== null) drawLines(root, markdownForEditing(held.current));
        onBlur?.();
      }}
    />
  );
}

/** The lines once the marks typed on the caret's line are read; null when there are none. */
function settle(lines: MarkdownLine[], caret: Point): Edited | null {
  const line = lines[caret.line];
  const read = line === undefined ? null : typedMarks(line);
  if (line === undefined || read === null) return null;
  // The marks are behind the caret: it keeps its distance from the line's end.
  const left = lineText(line).length - caret.offset;
  return {
    lines: lines.map((l, i) => (i === caret.line ? read : l)),
    caret: { line: caret.line, offset: Math.max(0, lineText(read).length - left) },
  };
}
