// The Reminders picker when the all-day time can't be read: it counts from
// keel-core's default rather than calling the setting off.
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { ReminderDraft } from "../bindings";
import { loadCoreForTests } from "../test/wasm";
import { resetAllDayTimeForTest, useAllDayTime } from "./allDayTime";
import type { Pop } from "./pop";
import { ReminderPicker } from "./ReminderPicker";

vi.mock("../ipc/invoke", () => ({ invoke: () => Promise.reject(new Error("no backend")) }));

beforeAll(loadCoreForTests);
beforeEach(resetAllDayTimeForTest);

export function Host() {
  const [open, setOpen] = useState<Pop>(null);
  const [drafts, setDrafts] = useState<ReminderDraft[]>([]);
  const allDay = useAllDayTime();
  return (
    <ReminderPicker
      reminders={drafts}
      text="Reminders"
      hasDue
      hasTime={false}
      allDay={allDay}
      today="2026-10-30"
      open={open}
      setOpen={setOpen}
      onChange={setDrafts}
    />
  );
}

it("an unreadable all-day time counts from the default, not as off", async () => {
  render(<Host />);
  fireEvent.click(screen.getByTitle("Reminders"));
  expect(
    await screen.findByText("No time set: on the day at 9 AM, the all-day reminder time in Settings."),
  ).toBeTruthy();
  expect((screen.getByText("On the day").closest("button") as HTMLButtonElement).disabled).toBe(false);
});
