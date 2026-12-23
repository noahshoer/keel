// The rich description field over keel-core's rules. The browser's own edits
// (typing, Bold) are stood in for; Enter, joining, pasting and undo are ours.
import { fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { writeMarkdown } from "../core";
import { typeRich } from "../test/rich";
import { loadCoreForTests } from "../test/wasm";
import { RichText } from "./RichText";
import { drawLines, placeCaret, readLines, selectionIn } from "./richDom";
import type { Point } from "./richLines";

beforeAll(() => {
  loadCoreForTests();
});

// biome-ignore lint/style/useComponentExportOnlyModules: a test harness, never hot-reloaded.
function Harness({ start, onInput }: { start: string; onInput: (s: string) => void }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <RichText
        className="desc"
        placeholder="Description"
        value={value}
        onInput={(s) => {
          onInput(s);
          setValue(s);
        }}
      />
      <button type="button" onClick={() => setValue("")} />
    </>
  );
}

function show(start: string) {
  const saved = vi.fn();
  const { container } = render(<Harness start={start} onInput={saved} />);
  const field = container.querySelector(".rich") as HTMLElement;
  field.focus();
  return { field, saved, clear: () => fireEvent.click(container.querySelector("button") as Element) };
}

/** Sends what the browser asks before an edit; true when the field did it itself. */
function ask(field: HTMLElement, inputType: string, data: string | null = null): boolean {
  const e = new InputEvent("beforeinput", { inputType, data, bubbles: true, cancelable: true });
  field.dispatchEvent(e);
  return e.defaultPrevented;
}

/** Types at the caret as a browser would, a character at a time. */
function type(field: HTMLElement, text: string): void {
  for (const data of text) {
    if (ask(field, "insertText", data)) continue;
    const selection = document.getSelection() as Selection;
    let node = selection.anchorNode as Node;
    let offset = selection.anchorOffset;
    if (!(node instanceof Text)) {
      const typed = document.createTextNode("");
      const there = node.childNodes[offset] ?? null;
      if (there instanceof HTMLBRElement) there.replaceWith(typed);
      else node.insertBefore(typed, there);
      node = typed;
      offset = 0;
    }
    (node as Text).insertData(offset, data);
    selection.collapse(node, offset + 1);
    field.dispatchEvent(new InputEvent("input", { inputType: "insertText", data, bubbles: true }));
  }
}

const lines = (field: HTMLElement) =>
  readLines(field).map((l) => `${l.bullet ?? "-"} ${l.runs.map((r) => r.text).join("|")}`);
const caret = (field: HTMLElement): Point | undefined => selectionIn(field)?.to;

describe("typing", () => {
  it("marks typed by hand turn into formatting, the cursor after them", () => {
    const { field, saved } = show("");
    type(field, "**bold** x");
    expect(field.querySelector("b")?.textContent).toBe("bold");
    expect(field.textContent).toBe("bold x");
    expect(caret(field)).toEqual({ line: 0, offset: 6 });
    expect(saved).toHaveBeenLastCalledWith("**bold** x");
  });

  it("`- ` makes a bullet, Enter the next one, and Enter in an empty one ends the list", () => {
    const { field, saved } = show("");
    type(field, "- a");
    expect(lines(field)).toEqual(["0 a"]);
    expect(ask(field, "insertParagraph")).toBe(true);
    type(field, "- b");
    expect(lines(field)).toEqual(["0 a", "1 b"]);
    ask(field, "insertParagraph");
    ask(field, "insertParagraph");
    ask(field, "insertParagraph");
    type(field, "end");
    expect(lines(field)).toEqual(["0 a", "1 b", "- end"]);
    expect(saved).toHaveBeenLastCalledWith("- a\n  - b\nend");
  });

  it("Enter finishes marks at the end of a line, and splits a line inside a style", () => {
    const { field, saved } = show("");
    type(field, "*it*");
    ask(field, "insertParagraph");
    expect(saved).toHaveBeenLastCalledWith("*it*\n");
    expect(field.querySelector("i")?.textContent).toBe("it");
    placeCaret(field, { line: 0, offset: 1 });
    ask(field, "insertParagraph");
    expect(saved).toHaveBeenLastCalledWith("*i*\n*t*\n");
    expect(caret(field)).toEqual({ line: 1, offset: 0 });
  });

  it("Backspace at a line's start steps a bullet out, then joins the line above", () => {
    const { field, saved } = show("one\n- two");
    placeCaret(field, { line: 1, offset: 0 });
    expect(ask(field, "deleteContentBackward")).toBe(true);
    expect(lines(field)).toEqual(["- one", "- two"]);
    ask(field, "deleteContentBackward");
    expect(saved).toHaveBeenLastCalledWith("onetwo");
    expect(caret(field)).toEqual({ line: 0, offset: 3 });
    // Inside a line it's the browser's.
    expect(ask(field, "deleteContentBackward")).toBe(false);
  });
});

describe("Apple's formatting", () => {
  it("leaves Bold and Italic to the browser and stores what they make", () => {
    const { field, saved } = show("pack the bag");
    expect(ask(field, "formatBold")).toBe(false);
    expect(ask(field, "formatItalic")).toBe(false);
    field.innerHTML = '<div>pack <b>the <span style="font-weight: normal">bag</span></b></div>';
    fireEvent.input(field);
    expect(saved).toHaveBeenLastCalledWith("pack **the** bag");
  });

  it("refuses what Markdown has no marks for", () => {
    const { field } = show("a");
    for (const type of ["formatUnderline", "formatStrikeThrough", "formatFontColor"])
      expect(ask(field, type)).toBe(true);
  });

  it("the list command makes bullets, and plain lines again", () => {
    const { field, saved } = show("a\nb");
    placeCaret(field, { line: 1, offset: 1 });
    ask(field, "insertUnorderedList");
    expect(saved).toHaveBeenLastCalledWith("a\n- b");
    ask(field, "insertUnorderedList");
    expect(saved).toHaveBeenLastCalledWith("a\nb");
  });
});

it("pastes text only, reading its Markdown", () => {
  const { field, saved } = show("ab");
  placeCaret(field, { line: 0, offset: 1 });
  fireEvent.paste(field, { clipboardData: { getData: () => "1\r\n- **2**\n3" } });
  expect(saved).toHaveBeenLastCalledWith("a1\n- **2**\n3b");
  expect(caret(field)).toEqual({ line: 2, offset: 1 });
});

it("undoes and redoes", () => {
  const { field } = show("ab");
  placeCaret(field, { line: 0, offset: 1 });
  ask(field, "insertParagraph");
  fireEvent.keyDown(field, { key: "z", metaKey: true });
  expect(lines(field)).toEqual(["- ab"]);
  ask(field, "historyRedo");
  expect(lines(field)).toEqual(["- a", "- b"]);
});

it("saves nothing until it's edited, and shows its placeholder when emptied", () => {
  const { field, saved, clear } = show("__b__ * odd\n* list");
  expect(saved).not.toHaveBeenCalled();
  clear();
  expect(field.childNodes).toHaveLength(0);
  typeRich(field, "x");
  typeRich(field, "");
  expect(field.childNodes).toHaveLength(0);
  expect(saved).toHaveBeenLastCalledWith("");
});

it("reads the shapes browsers leave", () => {
  const root = document.createElement("div");
  const read = (html: string) => {
    root.innerHTML = html;
    return writeMarkdown(readLines(root));
  };
  expect(read("typed<div>then Enter</div>")).toBe("typed\nthen Enter");
  expect(read("<div>a<br></div><div><br></div><div>b&nbsp;c</div>")).toBe("a\n\nb c");
  expect(read("<div>a<br>b</div>")).toBe("a\nb");
  expect(read('<ul><li data-depth="1">x</li></ul><strong>y</strong>')).toBe("  - x\n**y**");
  drawLines(root, []);
  expect(root.innerHTML).toBe("");
});
