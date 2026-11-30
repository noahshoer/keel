import { afterEach, describe, expect, it, vi } from "vitest";
import { stubMedia } from "../test/media";
import {
  attachHeadScroll,
  type Followed,
  followStep,
  headCollapse,
  headMetrics,
  listFade,
  titleMove,
  titleTrim,
} from "./headScroll";

describe("headMetrics", () => {
  it("at the default text size, is today's header: 42px of title row, rising 34px, to 20px", () => {
    const m = headMetrics(34, 17);
    expect(m.collapseBy).toBeCloseTo(42, 3);
    expect(m.liftBy).toBeCloseTo(34, 3);
    expect(m.scaleTo).toBeCloseTo(20 / 34, 6);
  });

  it("at AX5, the 40px title's row is taller and it shrinks to the 22px cap", () => {
    const m = headMetrics(40, 53);
    expect(m.collapseBy).toBeCloseTo(49.41, 2);
    expect(m.liftBy).toBeCloseTo(41.41, 2);
    expect(m.scaleTo).toBeCloseTo(22 / 40, 6);
  });

  it("below the default, the top-row title shrinks with the text", () => {
    expect(headMetrics(28, 14).scaleTo).toBeCloseTo((14 * 20) / 17 / 28, 6);
  });
});

describe("headCollapse", () => {
  it("collapses over the title row it is given", () => {
    expect(headCollapse(25.2, 49.4)).toBeCloseTo(0.5, 2);
    expect(titleMove(49.4, 49.4)).toBe(1);
    expect(listFade(49.4 + 16, true, 49.4)).toBeCloseTo(0.5, 6);
  });

  it("follows the list one to one until the title is in the top row", () => {
    expect(headCollapse(0)).toBe(0);
    expect(headCollapse(21.5)).toBe(0.5);
    expect(headCollapse(42)).toBe(1);
    expect(headCollapse(400)).toBe(1);
  });

  it("is fully open at a short list's resting position, its one pixel of bounce room", () => {
    expect(headCollapse(1)).toBe(0);
  });

  it("stays open while the list bounces past its top", () => {
    expect(headCollapse(-40)).toBe(0);
  });
});

describe("a short page (HIG step 14: the header stalled half-collapsed)", () => {
  // The list scrolls only 30px: the header finishes collapsing at its bottom
  // instead of stopping part way, and is home at its top.
  it("collapses over the page's own scroll range when that is shorter than the title row", () => {
    expect(headCollapse(1, 42, 30)).toBe(0);
    expect(headCollapse(15.5, 42, 30)).toBeCloseTo(0.5, 6);
    expect(headCollapse(30, 42, 30)).toBe(1);
    expect(titleMove(30, 42, 30)).toBe(1);
    expect(titleMove(8, 42, 30)).toBe(0);
    expect(listFade(30, true, 42, 30)).toBe(0);
    expect(listFade(30 + 16, true, 42, 30)).toBeCloseTo(0.5, 6);
  });

  it("a page that only rests on its pixel of bounce room stays open", () => {
    expect(headCollapse(1, 42, 1)).toBe(0);
    expect(titleMove(1, 42, 1)).toBe(0);
  });

  it("a long page is unchanged", () => {
    expect(headCollapse(21.5, 42, 2000)).toBe(0.5);
    expect(titleMove(25, 42, 2000)).toBe(0.5);
  });
});

describe("titleMove", () => {
  it("is done before the slow end of a spring-back, while the list's pace is still even", () => {
    expect(titleMove(1)).toBe(0);
    expect(titleMove(8)).toBe(0);
    expect(titleMove(25)).toBe(0.5);
    expect(titleMove(42)).toBe(1);
    expect(titleMove(400)).toBe(1);
  });

  it("stays home while the list bounces past its top", () => {
    expect(titleMove(-40)).toBe(0);
  });
});

describe("titleTrim (HIG step 15: a long collapsed title ran under the icons)", () => {
  // The phone's default title shrinks to 20/34 of its size in the top row.
  const scaleTo = 20 / 34;
  it("leaves a title alone when, collapsed, it ends before the first icon", () => {
    // Today on a 375 pt phone: View options at 327.
    expect(titleTrim({ left: 16, width: 343, shift: 0, scaleTo, firstIcon: 327, gap: 8 })).toBe(0);
  });
  it("narrows a long title beside Back so it ends the gap before the first icon", () => {
    // A 320 pt phone: the title starts 36 pt further right, beside Back; View options at 216.
    const trim = titleTrim({ left: 16, width: 288, shift: 36, scaleTo, firstIcon: 216, gap: 8 });
    expect(16 + 36 + (288 - trim) * scaleTo).toBeCloseTo(216 - 8);
  });
  it("narrows more as the text grows (a larger top-row size)", () => {
    const at = (s: number) =>
      titleTrim({ left: 16, width: 343, shift: 36, scaleTo: s, firstIcon: 271, gap: 8 });
    expect(at(0.8)).toBeGreaterThan(at(scaleTo));
  });
  it("never widens the title, and a page with no icons trims nothing", () => {
    expect(titleTrim({ left: 16, width: 100, shift: 0, scaleTo, firstIcon: 359, gap: 8 })).toBe(0);
    expect(
      titleTrim({ left: 16, width: 343, shift: 36, scaleTo, firstIcon: Number.POSITIVE_INFINITY, gap: 8 }),
    ).toBe(0);
  });
});

describe("listFade", () => {
  it("without a collapsing header, grows from the first pixel of scroll", () => {
    expect(listFade(0, false)).toBe(0);
    expect(listFade(16, false)).toBe(0.5);
    expect(listFade(32, false)).toBe(1);
  });

  it("with a collapsing header, waits until the list starts going under it", () => {
    expect(listFade(42, true)).toBe(0);
    expect(listFade(58, true)).toBe(0.5);
    expect(listFade(74, true)).toBe(1);
  });

  it("is gone while the list bounces past its top", () => {
    expect(listFade(-40, false)).toBe(0);
    expect(listFade(-40, true)).toBe(0);
  });
});

describe("followStep", () => {
  const still = (value: number) => ({ value, speed: 0 });
  const run = (from: number, to: number, frames: number) => {
    const seen = [still(from)];
    for (let i = 0; i < frames; i++) seen.push(followStep(seen[seen.length - 1] as Followed, to, 17));
    return seen;
  };
  const steps = (seen: Followed[]) => seen.slice(1).map((f, i) => f.value - (seen[i] as Followed).value);

  it("eases off from still, with no kick in its first frame", () => {
    const moved = steps(run(0, 1, 6));
    expect(moved[0]).toBeGreaterThan(0);
    expect(moved[1]).toBeGreaterThan(moved[0] as number);
    expect(moved[0]).toBeLessThan(0.1);
  });

  it("arrives without overshooting", () => {
    for (const f of run(0, 1, 200)) expect(f.value).toBeLessThanOrEqual(1);
  });

  it("lands exactly and stops", () => {
    const last = run(0, 1, 200).at(-1);
    expect(last).toEqual({ value: 1, speed: 0 });
  });

  it("moves at the same pace whatever the frame lengths", () => {
    const two = followStep(followStep(still(0), 1, 10), 1, 10);
    const one = followStep(still(0), 1, 20);
    expect(two.value).toBeCloseTo(one.value, 10);
    expect(two.speed).toBeCloseTo(one.speed, 10);
  });

  it("steadies a target that wobbles from frame to frame", () => {
    let f = still(0);
    let target = 0;
    const seen = [f];
    for (let i = 0; i < 12; i++) {
      target += i % 2 ? 0.01 : 0.05;
      f = followStep(f, target, 17);
      seen.push(f);
    }
    const moved = steps(seen).slice(6);
    const changes = moved.slice(1).map((m, i) => Math.abs(m - (moved[i] as number)));
    expect(Math.max(...changes)).toBeLessThan(0.01);
  });
});

describe("attachHeadScroll", () => {
  afterEach(() => vi.unstubAllGlobals());

  const phone = (matches: boolean) => stubMedia({ coarse: matches });
  const value = (el: HTMLElement, name: string) => Number(el.style.getPropertyValue(name));

  /** A scroller and target, with frames run by hand. */
  const setup = () => {
    let frames: FrameRequestCallback[] = [];
    let now = 0;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("performance", { now: () => now });
    const run = (count: number) => {
      for (let i = 0; i < count; i++) {
        now += 17;
        const due = frames;
        frames = [];
        for (const cb of due) cb(now);
      }
    };
    const scroller = document.createElement("div");
    const target = document.createElement("div");
    const scrollTo = (top: number) => {
      scroller.scrollTop = top;
      scroller.dispatchEvent(new Event("scroll"));
    };
    return { scroller, target, scrollTo, run, pending: () => frames.length };
  };

  it("starts exactly at the scroll position, with no frame needed", () => {
    phone(true);
    const { scroller, target } = setup();
    scroller.scrollTop = 58;
    attachHeadScroll(scroller, target);
    expect(value(target, "--head-collapse")).toBe(1);
    expect(value(target, "--title-move")).toBe(1);
    expect(value(target, "--list-fade")).toBe(0.5);
  });

  it("on the phone, the title holds still for the end of a spring-back while the header follows the list", () => {
    phone(true);
    const { scroller, target, scrollTo, run } = setup();
    attachHeadScroll(scroller, target);
    scrollTo(8);
    run(60);
    expect(value(target, "--head-collapse")).toBeGreaterThan(0);
    expect(value(target, "--title-move")).toBe(0);
  });

  it("on the phone, follows over several frames and lands exactly", () => {
    phone(true);
    const { scroller, target, scrollTo, run, pending } = setup();
    attachHeadScroll(scroller, target);
    scrollTo(58);
    expect(value(target, "--head-collapse")).toBe(0);
    run(1);
    const first = value(target, "--head-collapse");
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(1);
    run(60);
    expect(value(target, "--head-collapse")).toBe(1);
    expect(value(target, "--list-fade")).toBe(0.5);
    expect(pending()).toBe(0);
  });

  it("a flick stretching a short list past its end still moves the title", () => {
    phone(true);
    const { scroller, target, scrollTo, run } = setup();
    attachHeadScroll(scroller, target);
    scrollTo(176);
    run(60);
    expect(value(target, "--head-collapse")).toBe(1);
    expect(value(target, "--list-fade")).toBe(1);
  });

  it("stops following once detached", () => {
    phone(true);
    const { scroller, target, scrollTo, run, pending } = setup();
    const detach = attachHeadScroll(scroller, target);
    scrollTo(58);
    detach();
    run(5);
    expect(value(target, "--head-collapse")).toBe(0);
    expect(pending()).toBe(0);
  });

  it("measures the title again when the text size changes", () => {
    phone(true);
    const { scroller, target } = setup();
    const title = document.createElement("h1");
    title.className = "view-title";
    target.append(title);
    let titlePx = "34px";
    let rootPx = "17px";
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      const size = el === title ? titlePx : el === document.documentElement ? rootPx : null;
      return size === null
        ? style
        : new Proxy(style, { get: (t, k) => (k === "fontSize" ? size : Reflect.get(t, k)) });
    });
    const detach = attachHeadScroll(scroller, target);
    expect(target.style.getPropertyValue("--title-lift")).toBe("34px");
    expect(value(target, "--title-scale-to")).toBeCloseTo(20 / 34, 4);
    titlePx = "40px";
    rootPx = "53px";
    window.dispatchEvent(new Event("keel:text-size"));
    expect(Number.parseFloat(target.style.getPropertyValue("--title-lift"))).toBeCloseTo(41.41, 1);
    expect(value(target, "--title-scale-to")).toBeCloseTo(22 / 40, 4);
    detach();
    vi.restoreAllMocks();
  });

  it("elsewhere, the header never collapses", () => {
    phone(false);
    const { scroller, target, scrollTo, run } = setup();
    attachHeadScroll(scroller, target);
    scrollTo(16);
    run(60);
    expect(value(target, "--head-collapse")).toBe(0);
    expect(value(target, "--title-move")).toBe(0);
    expect(value(target, "--list-fade")).toBe(0.5);
  });

  it("measures the title's room from the header, not from the title it has already narrowed", () => {
    phone(true);
    const { scroller, target } = setup();
    target.style.padding = "0 16px";
    const back = document.createElement("button");
    back.className = "back-btn";
    const title = document.createElement("h1");
    title.className = "view-title";
    const icon = document.createElement("button");
    target.append(back, title, icon);
    Object.defineProperty(target, "clientWidth", { value: 320 });
    Object.defineProperty(title, "offsetLeft", { value: 16 });
    Object.defineProperty(icon, "offsetLeft", { value: 216 });
    // Already narrowed by an earlier trim, as when re-measured with the header collapsed.
    Object.defineProperty(title, "offsetWidth", { value: 265 });
    target.style.setProperty("--title-shift", "36px");
    attachHeadScroll(scroller, target);
    const want = titleTrim({ left: 16, width: 288, shift: 36, scaleTo: 20 / 34, firstIcon: 216, gap: 8 });
    expect(Number.parseFloat(target.style.getPropertyValue("--title-trim"))).toBeCloseTo(want);
  });
});
