import { act, render } from "@testing-library/react";
import { createRef, useState } from "react";
import { expect, it } from "vitest";
import { closeAndFocus } from "./focus";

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
