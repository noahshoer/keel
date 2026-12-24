// A description's lines as a rich text field holds them: drawing them, reading
// them back after the browser's own edits, and the caret between the two.
import type { MarkdownLine, MarkdownRun } from "../bindings";
import type { Point } from "./richLines";

const BLOCKS = new Set(["DIV", "P", "LI", "UL", "OL", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "H5", "H6"]);

/** Draws the lines: a `<div>` each, bullets in `<li>`s. No lines (or one empty plain one) leave the field empty. */
export function drawLines(root: HTMLElement, lines: MarkdownLine[]): void {
  const out: HTMLElement[] = [];
  const first = lines[0];
  const blank =
    first === undefined || (lines.length === 1 && first.bullet === null && first.runs.length === 0);
  for (const line of blank ? [] : lines) {
    const block = document.createElement(line.bullet === null ? "div" : "li");
    if (line.bullet === null) out.push(block);
    else {
      const depth = String(line.bullet);
      block.dataset["depth"] = depth;
      block.style.setProperty("--depth", depth);
      if (line.bullet > 0) block.className = "md-nested";
      let list = out.at(-1);
      if (list?.tagName !== "UL") {
        list = document.createElement("ul");
        list.className = "md-list";
        out.push(list);
      }
      list.append(block);
    }
    for (const run of line.runs) {
      let node: Node = document.createTextNode(run.text);
      // The elements the browser's own Bold and Italic make, so they can undo these too.
      for (const tag of [run.italic ? "i" : null, run.bold ? "b" : null]) {
        if (tag === null) continue;
        const el = document.createElement(tag);
        el.append(node);
        node = el;
      }
      block.append(node);
    }
    if (line.runs.length === 0) block.append(document.createElement("br"));
  }
  root.replaceChildren(...out);
}

type Style = { bold: boolean; italic: boolean };

function styleOf(el: HTMLElement, around: Style): Style {
  let { bold, italic } = around;
  if (el.tagName === "B" || el.tagName === "STRONG") bold = true;
  if (el.tagName === "I" || el.tagName === "EM") italic = true;
  const weight = el.style.fontWeight;
  if (weight !== "") bold = weight === "bold" || weight === "bolder" || Number(weight) >= 600;
  const slant = el.style.fontStyle;
  if (slant !== "") italic = slant !== "normal";
  return { bold, italic };
}

/** Reads the lines out of the field, whatever shape the browser's edits left. */
export function readLines(root: Node): MarkdownLine[] {
  const lines: MarkdownLine[] = [];
  // Whether the next text starts a line of its own, and with which bullet.
  let fresh = true;
  let bullet: number | null = null;
  const open = (): MarkdownLine => {
    const last = lines.at(-1);
    if (!fresh && last !== undefined) return last;
    const line = { bullet, runs: [] };
    lines.push(line);
    fresh = false;
    return line;
  };
  const walk = (node: Node, style: Style) => {
    if (node instanceof Text) {
      const text = node.data.replace(/\u00a0/g, " ").replace(/[\u200b\ufeff]/g, "");
      if (text === "") return;
      const { runs } = open();
      const last: MarkdownRun | undefined = runs.at(-1);
      if (last !== undefined && last.bold === style.bold && last.italic === style.italic) last.text += text;
      else runs.push({ text, ...style, link: null, at: 0 });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === "BR") {
      // Ends the line it's on; alone, it is the line.
      open();
      fresh = true;
      return;
    }
    const inner = styleOf(node, style);
    if (!BLOCKS.has(node.tagName)) {
      for (const child of node.childNodes) walk(child, inner);
      return;
    }
    const around = bullet;
    if (node.tagName === "LI") bullet = Number(node.dataset["depth"] ?? 0);
    fresh = true;
    const before = lines.length;
    for (const child of node.childNodes) walk(child, inner);
    // A block with nothing in it is an empty line.
    if (lines.length === before && node.tagName !== "UL" && node.tagName !== "OL") open();
    fresh = true;
    bullet = around;
  };
  for (const child of root.childNodes) walk(child, { bold: false, italic: false });
  return lines.length === 0 ? [{ bullet: null, runs: [] }] : lines;
}

/** Where a place in the field is in its lines. */
function pointOf(root: HTMLElement, node: Node, offset: number): Point {
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  const before = readLines(range.cloneContents());
  const text =
    before
      .at(-1)
      ?.runs.map((r) => r.text)
      .join("") ?? "";
  return { line: before.length - 1, offset: text.length };
}

/** The selection in the field, or null when it's elsewhere. */
export function selectionIn(root: HTMLElement): { from: Point; to: Point; collapsed: boolean } | null {
  const selection = document.getSelection();
  if (selection === null || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  return {
    from: pointOf(root, range.startContainer, range.startOffset),
    to: pointOf(root, range.endContainer, range.endOffset),
    collapsed: range.collapsed,
  };
}

/** Puts the caret at a place in the lines, as `drawLines` drew them. */
export function placeCaret(root: HTMLElement, { line, offset }: Point): void {
  const block = root.querySelectorAll("div, li")[line];
  const selection = document.getSelection();
  if (block === undefined) {
    selection?.collapse(root, 0);
    return;
  }
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let left = offset;
  let last: Text | null = null;
  while (walker.nextNode()) {
    last = walker.currentNode as Text;
    if (left <= last.length) break;
    left -= last.length;
  }
  if (last === null) selection?.collapse(block, 0);
  else selection?.collapse(last, Math.min(left, last.length));
}
