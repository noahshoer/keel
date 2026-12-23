// The description in the task view: rich text, with links that open until it's edited.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { mockLinksOpened } from "../ipc/mock";
import { sourceOffset } from "../markdown/sourceAt";
import { typeRich } from "../test/rich";
import { loadCoreForTests } from "../test/wasm";
import { Description } from "./Description";

beforeAll(() => {
  loadCoreForTests();
});

afterEach(() => {
  Reflect.deleteProperty(document, "caretPositionFromPoint");
});

// biome-ignore lint/style/useComponentExportOnlyModules: a test harness, never hot-reloaded.
function Harness({ start, onCommit }: { start: string; onCommit: () => void }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <Description value={value} autoFocus={false} onInput={setValue} onCommit={onCommit} />
      <button type="button">Elsewhere</button>
    </>
  );
}

function show(start: string) {
  const onCommit = vi.fn();
  render(<Harness start={start} onCommit={onCommit} />);
  return onCommit;
}

const read = () => document.querySelector(".tv-desc-read") as HTMLElement | null;
const field = () => document.querySelector(".rich.tv-desc") as HTMLElement;

it("a description without links is just the field", () => {
  show("**Pack**,\n- 2 * 3 snake_case");
  expect(read()).toBeNull();
  expect(field().querySelector("b")?.textContent).toBe("Pack");
  expect(field().querySelector("li")?.textContent).toBe("2 * 3 snake_case");
});

it("shows bold, italics, links and nested bullets without their marks", () => {
  show("**Pack** *light*\n\n- [list](https://a.com)\n  - socks\nDone");
  const el = read() as HTMLElement;
  expect(el.querySelector("strong")?.textContent).toBe("Pack");
  expect(el.querySelector("em")?.textContent).toBe("light");
  expect(el.querySelectorAll("ul")).toHaveLength(1);
  expect(
    [...el.querySelectorAll("li")].map((l) => [l.textContent, l.style.getPropertyValue("--depth")]),
  ).toEqual([
    ["list", "0"],
    ["socks", "1"],
  ]);
  expect([...el.querySelectorAll(".md-line")].map((l) => l.textContent)).toEqual(["Pack light", "", "Done"]);
});

it("a link opens outside Keel and doesn't start editing", async () => {
  show("See [docs](https://a.com/x)");
  const link = screen.getByRole("link", { name: "docs" });
  // false: the page itself doesn't follow it.
  expect(fireEvent.click(link)).toBe(false);
  await waitFor(() => expect(mockLinksOpened()).toEqual(["https://a.com/x"]));
  expect(read()).not.toBeNull();
});

it("a tap edits it with its links as typed, the cursor where it was tapped", async () => {
  const onCommit = show("Pack **light** [a](https://a.com)");
  const text = read()?.querySelector("strong span")?.firstChild as Text;
  document.caretPositionFromPoint = () => ({ offsetNode: text, offset: 2 }) as unknown as CaretPosition;
  fireEvent.click(text.parentElement as HTMLElement);
  expect(read()).toBeNull();
  expect(document.activeElement).toBe(field());
  expect(field().textContent).toBe("Pack light [a](https://a.com)");
  const caret = document.getSelection();
  expect([caret?.anchorNode?.textContent, caret?.anchorOffset]).toEqual(["light", 2]);
  act(() => field().blur());
  expect(onCommit).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(read()).not.toBeNull());
});

it("a link typed into it opens once the field is left", async () => {
  show("milk");
  act(() => field().focus());
  typeRich(field(), "https://a.com");
  expect(read()).toBeNull();
  act(() => field().blur());
  await waitFor(() => expect(read()?.querySelector("a")?.textContent).toBe("https://a.com"));
});

it("a press elsewhere keeps the layout until it's released, so its click lands", async () => {
  show("- www.milk.com");
  act(() => field().focus());
  expect(read()).toBeNull();
  const button = screen.getByText("Elsewhere");
  fireEvent.pointerDown(button);
  act(() => button.focus());
  await act(() => new Promise((r) => setTimeout(r, 20)));
  expect(read()).toBeNull();
  fireEvent.pointerUp(button);
  await waitFor(() => expect(read()).not.toBeNull());
});

it("a place outside the text is no place in it", () => {
  expect(sourceOffset(null, 0)).toBeNull();
  expect(sourceOffset(document.body, 3)).toBeNull();
});
