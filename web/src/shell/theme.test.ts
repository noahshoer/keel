import { afterEach, expect, it } from "vitest";
import { applyTheme, savedTheme, THEMES, themeName } from "./theme";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset["theme"];
});

it("defaults to the system theme", () => {
  expect(savedTheme()).toBe("system");
  localStorage.setItem("theme", "purple");
  expect(savedTheme()).toBe("system");
});

it("a saved theme survives a re-read", () => {
  applyTheme("dark");
  expect(savedTheme()).toBe("dark");
});

it("names the three themes in the order Settings shows them", () => {
  expect(THEMES.map(themeName)).toEqual(["System", "Light", "Dark"]);
});

it("applies and remembers a theme on <html>", () => {
  applyTheme("dark");
  expect(document.documentElement.dataset["theme"]).toBe("dark");
  expect(savedTheme()).toBe("dark");
  applyTheme("system");
  expect(document.documentElement.dataset["theme"]).toBeUndefined();
  expect(savedTheme()).toBe("system");
});
