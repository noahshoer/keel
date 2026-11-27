import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PickerHost } from "../sheets/pickerHost";
import { PickerFrame } from "./PickerFrame";

const close = vi.fn();
const frame = (
  <PickerFrame title="Reminders" className="menu reminder-pop" onClose={close}>
    <button type="button">10 min before</button>
  </PickerFrame>
);

it("without a host it is the placed popover, as before", () => {
  const { container } = render(
    <div className="chip-wrap">
      <button type="button">chip</button>
      {frame}
    </div>,
  );
  const pop = container.querySelector(".popover.menu.reminder-pop") as HTMLElement;
  expect(pop.textContent).toBe("10 min before");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("with a host it is a sheet titled for the picker, whose Done closes the picker", async () => {
  close.mockClear();
  render(<PickerHost.Provider value={true}>{frame}</PickerHost.Provider>);
  const sheet = screen.getByRole("dialog", { name: "Reminders" });
  expect(sheet.classList.contains("picker-sheet")).toBe(true);
  expect(sheet.querySelector(".sheet-body.menu.reminder-pop")?.textContent).toBe("10 min before");
  expect(document.querySelector(".popover")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
});

it("a host of false inside a host puts pickers back to popovers (the sub-task editor)", () => {
  render(
    <PickerHost.Provider value={true}>
      <PickerHost.Provider value={false}>
        <div className="chip-wrap">
          <button type="button">chip</button>
          {frame}
        </div>
      </PickerHost.Provider>
    </PickerHost.Provider>,
  );
  expect(document.querySelector(".popover.reminder-pop")).not.toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
});
