import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ArrangePanel } from "./ArrangePanel";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const narrow = () =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

const panel = () => (
  <ArrangePanel
    title="Filter"
    leading={{ label: "Reset", name: "Reset to default", run: () => {} }}
    anchor={{ current: null }}
    onClose={() => {}}
  >
    <p>body</p>
  </ArrangePanel>
);

it("the phone's sheet is the shared sheet: modal, a grabber, the action leading and Done trailing", () => {
  narrow();
  render(panel());
  const sheet = screen.getByRole("dialog", { name: "Filter" });
  expect(sheet.classList.contains("sheet")).toBe(true);
  expect(sheet.getAttribute("aria-modal")).toBe("true");
  expect(sheet.querySelector(".sheet-grabber")).not.toBeNull();
  expect([...sheet.querySelectorAll(".sheet-head button")].map((b) => b.textContent)).toEqual([
    "Reset",
    "Done",
  ]);
  expect(screen.getByRole("button", { name: "Reset to default" })).toBeTruthy();
  expect(document.querySelector(".arrange-scrim, .arrange-sheet")).toBeNull();
});

it("the popover is not modal", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  render(panel());
  expect(document.querySelector(".arrange-popover")?.getAttribute("aria-modal")).toBeNull();
});

it("the popover has the same title row, without a grabber, and Done closes it", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  const onClose = vi.fn();
  render(
    <ArrangePanel
      title="Sort"
      leading={{ label: "Reset", run: () => {} }}
      anchor={{ current: null }}
      onClose={onClose}
    >
      <p>body</p>
    </ArrangePanel>,
  );
  const pop = document.querySelector(".arrange-popover") as HTMLElement;
  expect(pop.querySelector(".sheet-grabber")).toBeNull();
  expect([...pop.querySelectorAll(".sheet-head button")].map((b) => b.textContent)).toEqual([
    "Reset",
    "Done",
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
