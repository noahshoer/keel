// Which repeat the Repeat menu's calendar shows: the typed one while it reads,
// else the task's own. 2026-10-30, a Friday, is today.
import { beforeAll, describe, expect, it } from "vitest";
import type { Repeats } from "../bindings";
import { readRepeat } from "../core";
import { loadCoreForTests } from "../test/wasm";
import { previewRepeats } from "./repeatPreview";

const TODAY = "2026-10-30";
const read = (text: string) => readRepeat(text, "", TODAY);
const current: Repeats = { rule: "Daily", from: "2026-10-30", until: null };

beforeAll(() => {
  loadCoreForTests();
});

describe("previewRepeats", () => {
  it("shows the task's repeat while nothing is typed", () => {
    expect(previewRepeats("", read, current)).toBe(current);
    expect(previewRepeats("   ", read, current)).toBe(current);
  });

  it("shows the typed repeat once it reads as one", () => {
    expect(previewRepeats("every monday", read, current)).toEqual(read("every monday")?.days);
  });

  it("falls back to the task's repeat while the text isn't one", () => {
    expect(previewRepeats("every blorp", read, current)).toBe(current);
  });

  it("shows nothing with no repeat and nothing readable", () => {
    expect(previewRepeats("every blorp", read, null)).toBeNull();
    expect(previewRepeats("", read, null)).toBeNull();
  });
});
