import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { OpenRequest } from "../bindings";
import * as fx from "../ipc/fixtures";
import * as ipc from "../ipc/invoke";
import { mockOpenRequest } from "../ipc/mock";
import { stubMedia } from "../test/media";
import { loadCoreForTests } from "../test/wasm";
import { App } from "./App";
import { viewOf } from "./openRequest";

beforeAll(loadCoreForTests);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const inbox = fx.projects.find((p) => p.is_inbox) as (typeof fx.projects)[number];
const project = fx.projects.find((p) => !p.is_inbox) as (typeof fx.projects)[number];
const titleOf = (c: HTMLElement) => c.querySelector(".view-title")?.textContent;
const cardTitle = () => document.querySelector<HTMLElement>(".editor textarea");

/** A request that comes while Keel is open: the page looks for one when it's shown again. */
const ask = (request: Omit<OpenRequest, "id">) =>
  act(async () => {
    mockOpenRequest(request);
    document.dispatchEvent(new Event("visibilitychange"));
  });

it("names each kind of page, and none that's gone", () => {
  const label = fx.labels[0] as (typeof fx.labels)[number];
  const filter = fx.filters[0] as (typeof fx.filters)[number];
  expect(viewOf({ kind: "today" }, fx)).toEqual({ kind: "today" });
  expect(viewOf({ kind: "project", id: inbox.id }, fx)).toEqual({ kind: "inbox" });
  expect(viewOf({ kind: "project", id: project.id }, fx)).toMatchObject({
    kind: "project",
    name: project.name,
  });
  expect(viewOf({ kind: "label", id: label.id }, fx)).toEqual({ kind: "label", name: label.name });
  expect(viewOf({ kind: "filter", id: filter.id }, fx)).toMatchObject({
    kind: "filter",
    query: filter.query,
  });
  for (const kind of ["project", "label", "filter"] as const)
    expect(viewOf({ kind, id: "gone" }, fx)).toBeNull();
});

it("starts on the page a widget asked for before Keel ran, with the add card open once", async () => {
  mockOpenRequest({ place: { kind: "project", id: project.id }, add: true });
  const { container } = render(<App />);
  await waitFor(() => expect(titleOf(container)).toBe(project.name));
  await waitFor(() => expect(cardTitle()).not.toBeNull());
  expect(document.activeElement).toBe(cardTitle());
  fireEvent.keyDown(cardTitle() as HTMLElement, { key: "Escape" });
  await waitFor(() => expect(cardTitle()).toBeNull());
});

it("goes to the page while Keel is open, closing an open task", async () => {
  const { container } = render(<App />);
  fireEvent.click(await screen.findByText("Do laundry"));
  await waitFor(() => expect(container.querySelector(".app.view-open")).not.toBeNull());
  await ask({ place: { kind: "project", id: inbox.id }, add: false });
  await waitFor(() => expect(titleOf(container)).toBe("Inbox"));
  await waitFor(() => expect(container.querySelector(".app.view-open")).toBeNull());
  expect(cardTitle()).toBeNull();
});

it("stays where it is when the page is gone", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const { container } = render(<App />);
  await screen.findByText("Do laundry");
  await ask({ place: { kind: "project", id: "gone" }, add: true });
  expect(titleOf(container)).toBe("Today");
  expect(cardTitle()).toBeNull();
  expect(quiet).not.toHaveBeenCalled();
  quiet.mockRestore();
});

it("asks again when iOS loses the first answer, and opens the card once", async () => {
  const invoke = ipc.invoke;
  let lost = 0;
  const spy = vi.spyOn(ipc, "invoke").mockImplementation(((name, args) => {
    const answer = invoke(name, args);
    if (name !== "open_request" || lost > 0) return answer;
    lost += 1;
    return answer.then(() => new Promise(() => {}));
  }) as typeof ipc.invoke);
  mockOpenRequest({ place: { kind: "project", id: inbox.id }, add: true });
  const { container } = render(<App />);
  await screen.findByText("Do laundry");
  expect(lost).toBe(1);
  const again = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  await again();
  await waitFor(() => expect(titleOf(container)).toBe("Inbox"));
  await waitFor(() => expect(cardTitle()).not.toBeNull());
  fireEvent.keyDown(cardTitle() as HTMLElement, { key: "Escape" });
  await waitFor(() => expect(cardTitle()).toBeNull());
  await again();
  expect(cardTitle()).toBeNull();
  spy.mockRestore();
});

it("on touch opens the card at once, and the page lands behind what's typed", async () => {
  stubMedia({ coarse: true });
  const invoke = ipc.invoke;
  let land = () => {};
  const held = new Promise<void>((done) => {
    land = done;
  });
  const spy = vi.spyOn(ipc, "invoke").mockImplementation(((name, args) => {
    const answer = invoke(name, args);
    return name === "project_view" ? held.then(() => answer) : answer;
  }) as typeof ipc.invoke);
  const { container } = render(<App />);
  await screen.findByText("Do laundry");
  const request = { place: { kind: "project", id: project.id }, add: true } as const;
  await ask(request);
  // The project hasn't loaded yet.
  expect(titleOf(container)).toBe("Today");
  const title = cardTitle() as HTMLTextAreaElement;
  expect(document.activeElement).toBe(title);
  expect(document.querySelector(".editor")?.textContent).toContain(project.name);
  fireEvent.change(title, { target: { value: "Buy milk" } });
  land();
  await waitFor(() => expect(titleOf(container)).toBe(project.name));
  // The widget tapped again: the same card, still with its text.
  await ask(request);
  expect(cardTitle()).toBe(title);
  expect(title.value).toBe("Buy milk");
  expect(document.querySelectorAll(".editor")).toHaveLength(1);
  fireEvent.keyDown(title, { key: "Escape" });
  await waitFor(() => expect(cardTitle()).toBeNull());
  spy.mockRestore();
});
