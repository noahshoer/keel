import { expect, test } from "vitest";
import { summary } from "./api-summary.ts";

const page = (heading: string) => `<!-- generated -->\n\n[Home](./index.md)\n\n## ${heading}\n\nBody\n`;

test("nests each page under the page its name extends", () => {
  const pages = {
    "index.md": page("API Reference"),
    "keel-web.md": page("keel-web package"),
    "keel-web.pan.md": page("pan namespace"),
    "keel-web.pan.canpan.md": page("pan.canPan() function"),
    "keel-web.drag.md": page("drag namespace"),
  };
  expect(summary(pages)).toBe(
    [
      "# Summary",
      "",
      "[API Reference](index.md)",
      "",
      "- [keel-web package](keel-web.md)",
      "  - [drag namespace](keel-web.drag.md)",
      "  - [pan namespace](keel-web.pan.md)",
      "    - [pan.canPan() function](keel-web.pan.canpan.md)",
      "",
    ].join("\n"),
  );
});

test("falls back to the file name when a page has no heading", () => {
  expect(summary({ "index.md": "", "keel-web.md": "no heading" })).toContain("- [keel-web](keel-web.md)");
});

test("escapes brackets in titles so the link still parses", () => {
  const pages = { "index.md": page("API"), "keel-web.md": page("Handlers[K] type") };
  expect(summary(pages)).toContain("- [Handlers\\[K\\] type](keel-web.md)");
});
