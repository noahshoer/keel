import { afterEach, expect, it, vi } from "vitest";
import { TEXT_SIZES } from "../styles/typeGroups";
import { installTextSize, textSizeLevel } from "./textSize";

let uninstall = () => {};
let rootPx = "17px";
const html = document.documentElement;

function stubRoot() {
  const real = window.getComputedStyle.bind(window);
  return vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
    const style = real(el, pseudo);
    if (el !== html) return style;
    return new Proxy(style, { get: (t, k) => (k === "fontSize" ? rootPx : Reflect.get(t, k)) });
  });
}

function setVisible(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
}

afterEach(() => {
  uninstall();
  vi.restoreAllMocks();
  delete html.dataset["textSize"];
  rootPx = "17px";
  setVisible("visible");
});

it.each(TEXT_SIZES)("$name ($rootPx px) is level $name's", ({ name, rootPx: px }) => {
  const want = ["xS", "S", "M", "L"].includes(name) ? null : px >= 28 ? "ax" : "large";
  expect(textSizeLevel(px)).toBe(want);
});

it("sets data-text-size from the root's size", () => {
  stubRoot();
  for (const [px, want] of [
    ["53px", "ax"],
    ["21px", "large"],
    ["17px", undefined],
    ["14px", undefined],
  ] as const) {
    rootPx = px;
    uninstall();
    uninstall = installTextSize(document, window).uninstall;
    expect(html.dataset["textSize"], px).toBe(want);
  }
});

it("reads the size again when Keel comes back from Settings, and says so once", () => {
  stubRoot();
  uninstall = installTextSize(document, window).uninstall;
  const changed = vi.fn();
  window.addEventListener("keel:text-size", changed);
  rootPx = "33px";
  setVisible("visible");
  document.dispatchEvent(new Event("visibilitychange"));
  expect(html.dataset["textSize"]).toBe("ax");
  expect(changed).toHaveBeenCalledTimes(1);
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pageshow"));
  expect(changed).toHaveBeenCalledTimes(1);
  window.removeEventListener("keel:text-size", changed);
});

it("doesn't read while hidden", () => {
  stubRoot();
  uninstall = installTextSize(document, window).uninstall;
  rootPx = "53px";
  setVisible("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  expect(html.dataset["textSize"]).toBeUndefined();
});

it("stops listening when uninstalled", () => {
  stubRoot();
  installTextSize(document, window).uninstall();
  rootPx = "53px";
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pageshow"));
  expect(html.dataset["textSize"]).toBeUndefined();
});
