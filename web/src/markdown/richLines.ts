// Edits to a description's lines as they're being typed (`RichText`): plain
// functions from lines to lines. What the lines are stored as is keel-core's
// (`writeMarkdown`).
import type { MarkdownLine, MarkdownRun } from "../bindings";

/** A place in the lines: which one, and how far in (UTF-16 units). */
export type Point = { line: number; offset: number };

export type Edited = { lines: MarkdownLine[]; caret: Point };

export const EMPTY: MarkdownLine = { bullet: null, runs: [] };

export const lineText = (line: MarkdownLine | undefined): string =>
  line === undefined ? "" : line.runs.map((r) => r.text).join("");

/** The runs between two offsets. */
function slice(runs: MarkdownRun[], from: number, to: number): MarkdownRun[] {
  const out: MarkdownRun[] = [];
  let at = 0;
  for (const run of runs) {
    const text = run.text.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (text !== "") out.push({ ...run, text });
    at += run.text.length;
  }
  return out;
}

/** Replaces what's between two places with `insert` (at least one line; its first and last join what's around them). */
export function replace(lines: MarkdownLine[], from: Point, to: Point, insert: MarkdownLine[]): Edited {
  const first = lines[from.line] ?? EMPTY;
  const last = lines[to.line] ?? EMPTY;
  const head = slice(first.runs, 0, from.offset);
  const tail = slice(last.runs, to.offset, Number.POSITIVE_INFINITY);
  const middle = insert.map((l) => ({ ...l }));
  const start = middle[0] ?? { ...EMPTY };
  if (middle.length === 0) middle.push(start);
  // Text dropped into a line keeps that line's bullet; an empty line takes the text's own.
  if (first.bullet !== null || head.length > 0) start.bullet = first.bullet;
  start.runs = [...head, ...start.runs];
  const end = middle.at(-1) ?? start;
  const caret = { line: from.line + middle.length - 1, offset: lineText(end).length };
  end.runs = [...end.runs, ...tail];
  return { lines: [...lines.slice(0, from.line), ...middle, ...lines.slice(to.line + 1)], caret };
}

const withBullet = (lines: MarkdownLine[], at: number, bullet: number | null): MarkdownLine[] =>
  lines.map((l, i) => (i === at ? { ...l, bullet } : l));

/** One step out: a nested bullet goes up a level, any other becomes a plain line. */
const outdent = (bullet: number): number | null => (bullet > 0 ? bullet - 1 : null);

/** Enter: a new line, a bullet after a bullet; in an empty bullet, a step out. */
export function enter(lines: MarkdownLine[], from: Point, to: Point): Edited {
  const line = lines[from.line];
  const bullet = line?.bullet ?? null;
  if (bullet !== null && lineText(line) === "")
    return { lines: withBullet(lines, from.line, outdent(bullet)), caret: from };
  const next = replace(lines, from, to, [
    { ...EMPTY, bullet },
    { ...EMPTY, bullet },
  ]);
  return { ...next, caret: { line: from.line + 1, offset: 0 } };
}

/** Backspace at the start of a line: a bullet steps out, a plain line joins the one above. Null when there's nothing to do. */
export function backspaceAtStart(lines: MarkdownLine[], at: number): Edited | null {
  const bullet = lines[at]?.bullet ?? null;
  if (bullet !== null)
    return { lines: withBullet(lines, at, outdent(bullet)), caret: { line: at, offset: 0 } };
  if (at === 0) return null;
  const end = { line: at - 1, offset: lineText(lines[at - 1]).length };
  return replace(lines, end, { line: at, offset: 0 }, [EMPTY]);
}

/** Makes the lines from `from` to `to` bullets, or plain lines when they all are bullets already. */
export function toggleBullets(lines: MarkdownLine[], from: number, to: number): MarkdownLine[] {
  const picked = lines.slice(from, to + 1);
  const all = picked.every((l) => l.bullet !== null);
  return lines.map((l, i) => (i < from || i > to ? l : { ...l, bullet: all ? null : (l.bullet ?? 0) }));
}
