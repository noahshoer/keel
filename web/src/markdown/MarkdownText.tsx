// A description with its formatting (bold, italics, links, bullet lists), read
// by keel-core's `markdown::read`. Links open outside Keel.
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import type { Markdown, MarkdownLine, MarkdownRun } from "../bindings";
import { log } from "../diag";
import { invoke } from "../ipc/invoke";

/** The text of a run in its style. `data-at` says where it is in the description as typed. */
function Styled({ run }: { run: MarkdownRun }) {
  let text: ReactNode = <span data-at={run.at}>{run.text}</span>;
  if (run.italic) text = <em>{text}</em>;
  if (run.bold) text = <strong>{text}</strong>;
  return text;
}

/** A link that opens outside Keel; the page itself never goes anywhere. */
function Link({ href, children }: { href: string; children: ReactNode }) {
  const open = (e: MouseEvent) => {
    e.preventDefault();
    invoke("open_link", { url: href }).catch((err: unknown) => log(`link: ${String(err)}`));
  };
  return (
    <a
      className="md-link"
      href={href}
      rel="noreferrer"
      draggable={false}
      onClick={open}
      // The middle button would open it inside the web view.
      onAuxClick={(e) => {
        if (e.button === 1) open(e);
      }}
    >
      {children}
    </a>
  );
}

function Runs({ runs }: { runs: MarkdownRun[] }) {
  return runs.map((run) =>
    run.link === null ? (
      <Styled key={run.at} run={run} />
    ) : (
      <Link key={run.at} href={run.link}>
        <Styled run={run} />
      </Link>
    ),
  );
}

/** Lines in groups: bullets that follow each other are one list. Each keeps its line number. */
type Group = { first: number; bullets: boolean; lines: MarkdownLine[] };

function groups(lines: MarkdownLine[]): Group[] {
  const out: Group[] = [];
  for (const [i, line] of lines.entries()) {
    const last = out.at(-1);
    if (line.bullet !== null && last?.bullets) last.lines.push(line);
    else out.push({ first: i, bullets: line.bullet !== null, lines: [line] });
  }
  return out;
}

/** The whole description, line by line. */
export function MarkdownText({ markdown }: { markdown: Markdown }) {
  return groups(markdown.lines).map((group) =>
    group.bullets ? (
      <ul key={group.first} className="md-list">
        {group.lines.map((line, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional pieces of one text.
            key={i}
            className={line.bullet ? "md-nested" : undefined}
            style={{ "--depth": line.bullet ?? 0 } as CSSProperties}
          >
            <Runs runs={line.runs} />
          </li>
        ))}
      </ul>
    ) : (
      group.lines.map((line) => (
        <div key={group.first} className="md-line">
          {line.runs.length === 0 ? <br /> : <Runs runs={line.runs} />}
        </div>
      ))
    ),
  );
}

/** The description on one line, for a list row. Links are only colored: a tap opens the task. */
export function MarkdownSummary({ markdown }: { markdown: Markdown }) {
  return markdown.lines.map((line, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional pieces of one text.
    <span key={i}>
      {i > 0 ? " " : null}
      {line.bullet === null ? null : "• "}
      {line.runs.map((run) => (
        <span key={run.at} className={run.link === null ? undefined : "md-link"}>
          <Styled run={run} />
        </span>
      ))}
    </span>
  ));
}
