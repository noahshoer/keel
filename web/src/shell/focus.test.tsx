import { act, render } from "@testing-library/react";
import { createRef, useRef, useState } from "react";
import { expect, it } from "vitest";
import { closeAndFocus, useDialogFocus } from "./focus";

const opener = createRef<HTMLButtonElement>();
let close = () => {};

// biome-ignore lint/style/useComponentExportOnlyModules: a test probe, never hot-reloaded.
function Probe() {
  const [open, setOpen] = useState(true);
  close = () => setOpen(false);
  return open ? <input /> : <button ref={opener} type="button" />;
}

it("closes the form, then focuses the opener it brought back", () => {
  render(<Probe />);
  act(() => closeAndFocus(close, opener));
  expect(document.activeElement).toBe(opener.current);
});

// biome-ignore lint/style/useComponentExportOnlyModules: a test probe, never hot-reloaded.
function Menu({ into }: { into?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, { into });
  return (
    <div ref={ref} tabIndex={-1} data-testid="dialog">
      <span>Title</span>
      <button type="button">First</button>
    </div>
  );
}

it("a dialog takes the focus itself, or gives it to what `into` names", () => {
  const { getByTestId, unmount } = render(<Menu />);
  expect(document.activeElement).toBe(getByTestId("dialog"));
  unmount();
  const second = render(<Menu into="button" />);
  expect(document.activeElement?.textContent).toBe("First");
  second.unmount();
});
