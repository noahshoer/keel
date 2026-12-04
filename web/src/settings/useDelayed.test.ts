import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useDelayed } from "./useDelayed";

afterEach(() => {
  vi.useRealTimers();
});

it("is false until the delay has passed, then true", () => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useDelayed(300));
  expect(result.current).toBe(false);
  act(() => {
    vi.advanceTimersByTime(299);
  });
  expect(result.current).toBe(false);
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(result.current).toBe(true);
});

it("leaves no timer behind once unmounted", () => {
  vi.useFakeTimers();
  const { unmount } = renderHook(() => useDelayed(300));
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
