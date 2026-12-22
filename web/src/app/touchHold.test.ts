import { afterEach, describe, expect, it } from "vitest";
import { holdTouches } from "./touchHold";

let release = () => {};
afterEach(() => {
  release();
  document.body.innerHTML = "";
});

/** Whether a drag that starts on `selector` is stopped. */
function stopped(selector: string): boolean {
  const move = new Event("touchmove", { bubbles: true, cancelable: true });
  document.querySelector(selector)?.dispatchEvent(move);
  return move.defaultPrevented;
}

function page(): void {
  document.body.innerHTML = `
    <div class="scrim"></div>
    <div class="long" style="overflow-y: auto"><button></button></div>
    <div class="short" style="overflow-y: auto"><button></button></div>
    <div class="pills" style="overflow-x: auto"><button></button></div>
    <textarea></textarea>`;
  Object.defineProperty(document.querySelector(".long"), "scrollHeight", { value: 900 });
  Object.defineProperty(document.querySelector(".pills"), "scrollWidth", { value: 900 });
}

describe("holdTouches", () => {
  it("stops a drag on the dim layer, or on a picker with nothing to scroll", () => {
    page();
    release = holdTouches();
    expect(stopped(".scrim")).toBe(true);
    expect(stopped(".short button")).toBe(true);
  });

  it("leaves a long picker, the pills and a field their drags", () => {
    page();
    release = holdTouches();
    expect(stopped(".long button")).toBe(false);
    expect(stopped(".pills button")).toBe(false);
    expect(stopped("textarea")).toBe(false);
  });

  it("lets go", () => {
    page();
    holdTouches()();
    expect(stopped(".scrim")).toBe(false);
  });
});
