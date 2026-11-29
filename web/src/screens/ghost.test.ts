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
