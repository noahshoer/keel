import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { OpenRequest } from "../bindings";
import * as fx from "../ipc/fixtures";
import { mockOpenRequest } from "../ipc/mock";
import { loadCoreForTests } from "../test/wasm";
import { App } from "./App";
import { viewOf } from "./openRequest";

beforeAll(loadCoreForTests);
afterEach(cleanup);

const inbox = fx.projects.find((p) => p.is_inbox) as (typeof fx.projects)[number];
const project = fx.projects.find((p) => !p.is_inbox) as (typeof fx.projects)[number];
const titleOf = (c: HTMLElement) => c.querySelector(".view-title")?.textContent;
const cardTitle = () => document.querySelector<HTMLElement>(".editor textarea");

/** A request that comes while Keel is open: the page looks for one when it's shown again. */
const ask = (request: OpenRequest) =>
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
