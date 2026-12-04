import { afterEach, expect, it } from "vitest";
import { ghost } from "./ghost";

afterEach(() => {
  document.body.innerHTML = "";
});

it("the still copy of the page left behind is hidden from VoiceOver and can't be reached", () => {
  document.body.innerHTML = `<div class="app"><main class="main"><div class="content"><button class="back-btn" aria-label="Back"></button></div></main></div>`;
  ghost("push", document);
  const g = document.querySelector<HTMLElement>(".view-ghost");
  expect(g?.getAttribute("aria-hidden")).toBe("true");
  expect(g?.inert).toBe(true);
});

it("carries the page colour the header and its fade paint with (--page-bg is set on .main, which the copy is outside)", () => {
  document.body.innerHTML = `<div class="app"><main class="main" style="--page-bg: rgb(26, 26, 26)"><div class="content"><div class="view-head"></div></div></main></div>`;
  ghost("pop", document);
  const g = document.querySelector<HTMLElement>(".view-ghost");
  expect(g?.style.getPropertyValue("--page-bg").trim()).toBe("rgb(26, 26, 26)");
});
