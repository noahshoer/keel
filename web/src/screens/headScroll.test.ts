import { afterEach, describe, expect, it, vi } from "vitest";
import { attachHeadScroll, listUnder, titleUnder } from "./headScroll";

describe("titleUnder", () => {
  it("is false while any of the large title is still below the top bar", () => {
    expect(titleUnder(0, 42)).toBe(false);
    expect(titleUnder(41, 42)).toBe(false);
  });

  it("is true once the large title has gone under the top bar", () => {
    expect(titleUnder(42, 42)).toBe(true);
    expect(titleUnder(400, 42)).toBe(true);
  });

  it("is false while the list bounces past its top", () => {
    expect(titleUnder(-30, 42)).toBe(false);
  });

  it("is false with no large title drawn (wider layouts hide it)", () => {
    expect(titleUnder(400, 0)).toBe(false);
  });
});

describe("listUnder", () => {
  it("is false at rest at the top, and on a short list's one pixel of bounce room", () => {
    expect(listUnder(0)).toBe(false);
    expect(listUnder(1)).toBe(false);
  });

  it("is true once the list goes under the top bar", () => {
    expect(listUnder(2)).toBe(true);
  });

  it("is false while the list bounces past its top", () => {
    expect(listUnder(-12)).toBe(false);
  });
});

describe("attachHeadScroll", () => {
  afterEach(() => vi.restoreAllMocks());

  /** A list holding a large title `height` tall, and its header. */
  const setup = (height = 42) => {
    const scroller = document.createElement("div");
    const target = document.createElement("div");
    const large = document.createElement("h1");
    large.className = "large-title";
    scroller.append(large);
    vi.spyOn(large, "offsetHeight", "get").mockImplementation(() => height);
    const scrollTo = (top: number) => {
      scroller.scrollTop = top;
      scroller.dispatchEvent(new Event("scroll"));
    };
    const setHeight = (h: number) => {
      height = h;
    };
    return { scroller, target, scrollTo, setHeight };
  };
  const under = (el: HTMLElement, which: "title" | "list") =>
    el.getAttribute(`data-${which}-under`) === "true";

  it("starts from where the list is, with nothing to wait for", () => {
    const { scroller, target } = setup();
    scroller.scrollTop = 58;
    attachHeadScroll(scroller, target);
    expect(under(target, "title")).toBe(true);
    expect(under(target, "list")).toBe(true);
  });

  it("follows the scroll both ways", () => {
    const { scroller, target, scrollTo } = setup();
    attachHeadScroll(scroller, target);
    expect(under(target, "title")).toBe(false);
    expect(under(target, "list")).toBe(false);
    scrollTo(20);
    expect(under(target, "title")).toBe(false);
    expect(under(target, "list")).toBe(true);
    scrollTo(42);
    expect(under(target, "title")).toBe(true);
    scrollTo(10);
    expect(under(target, "title")).toBe(false);
    scrollTo(0);
    expect(under(target, "list")).toBe(false);
  });

  it("measures the large title again when the text size changes", () => {
    const { scroller, target, scrollTo, setHeight } = setup(42);
    attachHeadScroll(scroller, target);
    scrollTo(45);
    expect(under(target, "title")).toBe(true);
    setHeight(50);
    window.dispatchEvent(new Event("keel:text-size"));
    expect(under(target, "title")).toBe(false);
  });

  it("measures it again when the window changes", () => {
    const { scroller, target, scrollTo, setHeight } = setup(42);
    attachHeadScroll(scroller, target);
    scrollTo(45);
    setHeight(0);
    window.dispatchEvent(new Event("resize"));
    expect(under(target, "title")).toBe(false);
  });

  it("stops following once detached", () => {
    const { scroller, target, scrollTo } = setup();
    const detach = attachHeadScroll(scroller, target);
    detach();
    scrollTo(58);
    expect(under(target, "title")).toBe(false);
    expect(under(target, "list")).toBe(false);
  });
});
