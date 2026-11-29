import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TabBarView } from "./TabBar";

const bar = (over: Partial<Parameters<typeof TabBarView>[0]> = {}) => {
  const onTab = vi.fn();
  const r = render(<TabBarView current="today" day={29} hidden={false} onTab={onTab} {...over} />);
  return { onTab, ...r };
};

describe("TabBar", () => {
  it("is a nav of four named tabs and the Search button", () => {
    bar();
    expect(screen.getByRole("navigation", { name: "Tabs" })).toBeTruthy();
    // By accessible name (the Today icon's day number is aria-hidden).
    const buttons = screen.getAllByRole("button");
    for (const [i, name] of ["Inbox", "Today", "Upcoming", "Browse", "Search"].entries())
      expect(screen.getByRole("button", { name })).toBe(buttons[i]);
  });

  it("marks the tab showing as the current page", () => {
    bar({ current: "browse" });
    expect(screen.getByRole("button", { name: "Browse" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: "Today" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("button", { name: "Search" }).getAttribute("aria-current")).toBeNull();
  });

  it("marks Search when Search is showing", () => {
    bar({ current: "search" });
    expect(screen.getByRole("button", { name: "Search" }).getAttribute("aria-current")).toBe("page");
  });

  it("a tap says which tab", () => {
    const { onTab } = bar();
    fireEvent.click(screen.getByRole("button", { name: "Upcoming" }));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(onTab.mock.calls).toEqual([["upcoming"], ["search"]]);
  });

  it("hides with the keyboard up, out of reach of VoiceOver and taps", () => {
    const { container } = bar({ hidden: true });
    const root = container.querySelector(".tab-bar") as HTMLElement;
    expect(root.hasAttribute("hidden") || root.getAttribute("aria-hidden") === "true").toBe(true);
    expect(root.dataset["keyboard"]).toBe("up");
  });
});
