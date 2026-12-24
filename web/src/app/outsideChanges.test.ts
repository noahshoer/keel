import { afterEach, expect, test, vi } from "vitest";
import { watchOutsideChanges } from "./outsideChanges";

afterEach(() => {
  delete window.__TAURI__;
  vi.restoreAllMocks();
});

function fakeTauri() {
  let handler: (() => void) | undefined;
  const unlisten = vi.fn();
  const listen = vi.fn((_event: string, h: () => void) => {
    handler = h;
    return Promise.resolve(unlisten);
  });
  window.__TAURI__ = { core: { invoke: vi.fn() }, event: { listen } };
  return { listen, unlisten, send: () => handler?.() };
}

test("reloads when Rust says tasks changed, until stopped", async () => {
  const tauri = fakeTauri();
  const onChange = vi.fn();
  const stop = watchOutsideChanges(onChange);
  expect(tauri.listen).toHaveBeenCalledWith("tasks-changed", expect.any(Function));
  tauri.send();
  expect(onChange).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  stop();
  expect(tauri.unlisten).toHaveBeenCalledTimes(1);
});

test("stopping before the listener is ready still removes it", async () => {
  const tauri = fakeTauri();
  watchOutsideChanges(vi.fn())();
  await vi.waitFor(() => expect(tauri.unlisten).toHaveBeenCalledTimes(1));
});

test("coming back to the page reloads; leaving it doesn't", () => {
  const onChange = vi.fn();
  const stop = watchOutsideChanges(onChange);
  const visible = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  expect(onChange).not.toHaveBeenCalled();
  visible.mockReturnValue("visible");
  document.dispatchEvent(new Event("visibilitychange"));
  expect(onChange).toHaveBeenCalledTimes(1);
  stop();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(onChange).toHaveBeenCalledTimes(1);
});
