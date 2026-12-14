// Writes the SUMMARY.md that mdBook needs for the TypeScript reference
// (`pnpm run docs:api`). API Documenter names each page after its item's path,
// `keel-web.pan.canpan.md`, so a page's parent is the longest page name it
// extends. Plan: docs/superpowers/plans/2026-12-13-docs-site.md
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** File name → Markdown, as API Documenter wrote it. */
export type Pages = Record<string, string>;

const ROOT = "index.md";

function title(file: string, markdown: string): string {
  const heading = /^## (.+)$/m.exec(markdown)?.[1] ?? file.replace(/\.md$/, "");
  return heading.replace(/[[\]]/g, "\\$&");
}

function parent(file: string, pages: Pages): string | undefined {
  const parts = file.replace(/\.md$/, "").split(".");
  for (let n = parts.length - 1; n > 0; n--) {
    const candidate = `${parts.slice(0, n).join(".")}.md`;
    if (candidate in pages) return candidate;
  }
  return undefined;
}

/** The SUMMARY.md for `pages`: index.md first, then every other page nested under its parent. */
export function summary(pages: Pages): string {
  const children = new Map<string | undefined, string[]>();
  for (const file of Object.keys(pages).sort()) {
    if (file === ROOT) continue;
    const up = parent(file, pages);
    children.set(up, [...(children.get(up) ?? []), file]);
  }
  const lines = ["# Summary", "", `[${title(ROOT, pages[ROOT] ?? "")}](${ROOT})`, ""];
  const walk = (at: string | undefined, depth: number): void => {
    for (const file of children.get(at) ?? []) {
      lines.push(`${"  ".repeat(depth)}- [${title(file, pages[file] ?? "")}](${file})`);
      walk(file, depth + 1);
    }
  };
  walk(undefined, 0);
  return `${lines.join("\n")}\n`;
}

function main(): void {
  const dir = process.argv[2];
  if (dir === undefined) throw new Error("usage: node scripts/api-summary.ts <markdown dir>");
  const pages: Pages = {};
  for (const file of readdirSync(dir)) {
    if (file.endsWith(".md") && file !== "SUMMARY.md") pages[file] = readFileSync(join(dir, file), "utf8");
  }
  writeFileSync(join(dir, "SUMMARY.md"), summary(pages));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
