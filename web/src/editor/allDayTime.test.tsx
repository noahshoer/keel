import { act, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { loadCoreForTests } from "../test/wasm";
import { resetAllDayTimeForTest, setAllDayTime, useAllDayTime } from "./allDayTime";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("../ipc/invoke", () => ({ invoke }));

beforeAll(loadCoreForTests);
beforeEach(() => {
  resetAllDayTimeForTest();
  invoke.mockReset();
});

export function Show() {
  const t = useAllDayTime();
  return <div data-testid="t">{t === undefined ? "unread" : t === null ? "off" : t}</div>;
}

it("reads the setting once and shares it", async () => {
  invoke.mockResolvedValue({ all_day_time: "08:30" });
  render(
    <>
      <Show />
      <Show />
    </>,
  );
  expect(screen.getAllByTestId("t")[0]?.textContent).toBe("unread");
  expect(await screen.findAllByText("08:30")).toHaveLength(2);
  expect(invoke).toHaveBeenCalledTimes(1);
});

it("setAllDayTime updates what is shown", async () => {
  invoke.mockResolvedValue({ all_day_time: "08:30" });
  render(<Show />);
  await screen.findByText("08:30");
  act(() => setAllDayTime(null));
  expect(screen.getByTestId("t").textContent).toBe("off");
  act(() => setAllDayTime("10:00"));
  expect(screen.getByTestId("t").textContent).toBe("10:00");
});

it("an unreadable setting is the default, not off", async () => {
  invoke.mockRejectedValue(new Error("no backend"));
  render(<Show />);
  expect(await screen.findByText("09:00")).toBeTruthy();
});
