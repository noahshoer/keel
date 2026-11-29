import { afterEach, expect, it, vi } from "vitest";
import { mockPageScrollHeld } from "../ipc/mock";
import { holdPage, holdWhileFieldFocused } from "./pageHold";

const settled = () => vi.waitFor(() => Promise.resolve());

afterEach(async () => {
  await settled();
});

it("holds the page until the last holder lets go", async () => {
  const first = holdPage();
  const second = holdPage();
  await vi.waitFor(() => expect(mockPageScrollHeld()).toBe(true));
  first();
  await settled();
  expect(mockPageScrollHeld()).toBe(true);
  second();
  await vi.waitFor(() => expect(mockPageScrollHeld()).toBe(false));
});

it("letting go twice counts once", async () => {
  const first = holdPage();
  const second = holdPage();
  first();
  first();
  await settled();
  await vi.waitFor(() => expect(mockPageScrollHeld()).toBe(true));
  second();
  await vi.waitFor(() => expect(mockPageScrollHeld()).toBe(false));
});

it("holds while a field inside the element has focus, across its fields", async () => {
  document.body.innerHTML = `<div id="b"><input id="a1"><input id="a2"></div><input id="out">`;
  const stop = holdWhileFieldFocused(document.getElementById("b") as HTMLElement);
  (document.getElementById("a1") as HTMLInputElement).focus();
  await vi.waitFor(() => expect(mockPageScrollHeld()).toBe(true));
  (document.getElementById("a2") as HTMLInputElement).focus();
  await settled();
  expect(mockPageScrollHeld()).toBe(true);
  (document.getElementById("out") as HTMLInputElement).focus();
  await vi.waitFor(() => expect(mockPageScrollHeld()).toBe(false));
  stop();
  document.body.innerHTML = "";
});
