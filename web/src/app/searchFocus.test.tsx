import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { mockHandlers } from "../ipc/mock";
import { stubMediaLive } from "../test/media";
import { setWidth } from "../test/touch";
import { loadCoreForTests } from "../test/wasm";
import { App } from "./App";

beforeAll(() => {
  loadCoreForTests();
});

// Every load starts with `list_projects`: while `held` is set, it waits for `release`.
let held = false;
let waiting: (() => void)[] = [];
const release = () =>
  act(async () => {
    held = false;
    for (const go of waiting.splice(0)) go();
  });

beforeEach(() => {
  held = false;
  waiting = [];
  const real = mockHandlers as unknown as Record<string, (a: unknown) => Promise<unknown>>;
  window.__TAURI__ = {
    core: {
      invoke: async (cmd, args) => {
        if (cmd === "list_projects" && held) await new Promise<void>((go) => waiting.push(go));
        return real[cmd]?.((args as { args: unknown }).args) ?? null;
      },
    },
  };
});

afterEach(() => {
  delete window.__TAURI__;
  vi.unstubAllGlobals();
  setWidth(1024);
});

const phone = () => {
  setWidth(390);
  stubMediaLive({ wide: false });
};
const desktop = () => stubMediaLive({ wide: true });
const box = () => document.querySelector(".main .search-input") as HTMLInputElement;
const field = () => document.querySelector(".sidebar-search-input") as HTMLInputElement;
const title = () => document.querySelector(".main .view-title")?.textContent;
const tab = (name: string) =>
  within(document.querySelector(".tab-bar") as HTMLElement).getByRole("button", { name });
const pause = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

it("on desktop / focuses the sidebar's field at once, before Search has loaded", async () => {
  desktop();
  render(<App />);
  await screen.findByText("Do laundry");
  held = true;
  fireEvent.keyDown(document, { key: "/" });
  expect(document.activeElement).toBe(field());
  await release();
  expect(document.activeElement).toBe(field());
});

it("/ pressed while the app is still loading focuses the field once it's there", async () => {
  desktop();
  held = true;
  render(<App />);
  fireEvent.keyDown(document, { key: "/" });
  await pause(100);
  expect(field()).toBeNull();
  await release();
  await waitFor(() => expect(document.activeElement).toBe(field()));
});

it("on a phone the box has the focus as soon as a slow Search lands", async () => {
  phone();
  render(<App />);
  await screen.findByText("Do laundry");
  held = true;
  fireEvent.click(tab("Search"));
  await pause(100);
  expect(box()).toBeNull();
  await release();
  await waitFor(() => expect(document.activeElement).toBe(box()));
});

it("with Search already open, its tab and / focus the box again, inside the tap", async () => {
  phone();
  render(<App />);
  await screen.findByText("Do laundry");
  fireEvent.click(tab("Search"));
  await waitFor(() => expect(box()).not.toBeNull());
  for (const again of [
    () => fireEvent.click(tab("Search")),
    () => fireEvent.keyDown(document, { key: "/" }),
    () => fireEvent.click(tab("Search")),
  ]) {
    act(() => box().blur());
    again();
    expect(document.activeElement).toBe(box());
  }
});

it("a reload doesn't take the focus back to a box that was left", async () => {
  desktop();
  render(<App />);
  await screen.findByText("Do laundry");
  fireEvent.keyDown(document, { key: "/" });
  await waitFor(() => expect(title()).toBe("Search"));
  act(() => field().blur());
  fireEvent.click(document.querySelector(".main .view-toggle") as HTMLElement);
  await pause(100);
  expect(document.activeElement).not.toBe(field());
});

it("leaving Search before it has loaded drops the request", async () => {
  phone();
  render(<App />);
  await screen.findByText("Do laundry");
  held = true;
  fireEvent.click(tab("Search"));
  fireEvent.click(tab("Inbox"));
  await release();
  await waitFor(() => expect(title()).toBe("Inbox"));
  fireEvent.click(tab("Browse"));
  await waitFor(() => expect(title()).toBe("Browse"));
  expect(document.activeElement?.tagName).not.toBe("INPUT");
});
