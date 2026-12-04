import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { stubMedia } from "../test/media";
import { setWidth, touch } from "../test/touch";
import { installSheetClose, type SheetClose } from "./sheetClose";

let ctl: SheetClose;
let onClose: ReturnType<typeof vi.fn<() => void>>;

const el = (id: string) => document.getElementById(id) as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  setWidth(390);
  stubMedia();
  document.body.innerHTML = `
    <main id="list">List</main>
    <div class="sheet-scrim" id="scrim"></div>
    <div class="sheet" id="sheet">
      <div class="sheet-grabber" id="grab"></div>
      <div class="sheet-body" id="body"><div id="row">Row</div><textarea id="field"></textarea>
        <div class="wheel" data-pan-own><div class="wheel-col loop" id="wheel">May</div></div></div>
    </div>`;
  Object.defineProperty(el("sheet"), "offsetHeight", { configurable: true, value: 300 });
  onClose = vi.fn<() => void>();
  ctl = installSheetClose(document, el("sheet"), () => el("scrim"), onClose);
});

afterEach(() => {
  ctl.uninstall();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

/** A swipe down on `target` by `dy`, slow (no flick). */
function swipe(target: HTMLElement, dy: number, ms = 1000) {
  touch("touchstart", target, 100, 20, 0);
  touch("touchmove", target, 100, 30, 10);
  touch("touchmove", target, 100, 20 + dy, ms);
  touch("touchend", target, 100, 20 + dy, ms + 10);
}

it("close slides the sheet off, then calls onClose once", () => {
  ctl.close();
  ctl.close();
  expect(el("sheet").style.transform).toBe("translateY(100%)");
  expect(el("scrim").style.opacity).toBe("0");
  expect(onClose).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("under Reduce Motion close calls onClose at once, without the slide", () => {
  stubMedia({ reduced: true });
  ctl.close();
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(el("sheet").style.transform).toBe("");
});

it("a swipe down past halfway follows the finger and closes", () => {
  touch("touchstart", el("grab"), 100, 20, 0);
  touch("touchmove", el("grab"), 100, 30, 10);
  touch("touchmove", el("grab"), 100, 110, 1000);
  expect(el("sheet").style.transform).toBe("translateY(80px)");
  touch("touchmove", el("grab"), 100, 190, 2000);
  touch("touchend", el("grab"), 100, 190, 2010);
  vi.runAllTimers();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("a short slow swipe springs back", () => {
  swipe(el("row"), 80);
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
  expect(el("sheet").style.transform).toBe("translateY(0px)");
  expect(el("scrim").style.opacity).toBe("1");
});

it("a flick down closes however short", () => {
  swipe(el("row"), 60, 40);
  vi.runAllTimers();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("a swipe up does nothing", () => {
  touch("touchstart", el("row"), 100, 200, 0);
  touch("touchmove", el("row"), 100, 100, 100);
  touch("touchend", el("row"), 100, 100, 110);
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
  expect(el("sheet").style.transform).toBe("");
});

it("a swipe in scrolled content scrolls it instead", () => {
  el("body").scrollTop = 40;
  Object.defineProperty(el("body"), "scrollTop", { configurable: true, value: 40 });
  swipe(el("row"), 200);
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
});

it("a swipe in a focused field is the field's", () => {
  el("field").focus();
  swipe(el("field"), 200);
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
});

it("a swipe outside the sheet isn't its", () => {
  swipe(el("list"), 200);
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
});

it("no swipe at 900 px and up", () => {
  setWidth(1000);
  swipe(el("row"), 200);
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
});

it("a swipe after close has begun doesn't close twice", () => {
  ctl.close();
  swipe(el("row"), 200);
  vi.runAllTimers();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("a flick on a wheel (month, year, time) spins the wheel, not the sheet", () => {
  swipe(el("wheel"), 60, 40);
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
  expect(el("sheet").style.transform).toBe("");
});

it("goes inert as it starts to close, so nothing in it takes a second tap during the slide", () => {
  expect(el("sheet").hasAttribute("inert")).toBe(false);
  ctl.close();
  expect(el("sheet").hasAttribute("inert")).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
});

it("still calls onClose once when it's taken away in the middle of its slide (its row remounted)", () => {
  ctl.close();
  ctl.uninstall();
  expect(onClose).toHaveBeenCalledTimes(1);
  vi.runAllTimers();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("doesn't call onClose on uninstall when it wasn't closing, or had already closed", () => {
  ctl.uninstall();
  expect(onClose).not.toHaveBeenCalled();
  ctl = installSheetClose(document, el("sheet"), () => el("scrim"), onClose);
  ctl.close();
  vi.runAllTimers();
  ctl.uninstall();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("a swipe that starts on a row that scrolls sideways (the filter chips) is the row's, not the sheet's", () => {
  const row = document.createElement("div");
  row.id = "chips";
  row.style.overflowX = "auto";
  el("body").append(row);
  Object.defineProperty(row, "scrollWidth", { configurable: true, value: 600 });
  Object.defineProperty(row, "clientWidth", { configurable: true, value: 300 });
  swipe(row, 200);
  expect(el("sheet").style.transform).toBe("");
  vi.runAllTimers();
  expect(onClose).not.toHaveBeenCalled();
});

it("a row that doesn't overflow sideways doesn't stop the swipe", () => {
  const row = document.createElement("div");
  row.style.overflowX = "auto";
  el("body").append(row);
  swipe(row, 200);
  vi.runAllTimers();
  expect(onClose).toHaveBeenCalledTimes(1);
});
