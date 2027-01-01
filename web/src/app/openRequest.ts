// Opening the page a widget asks for. The widget's action runs in Rust
// (crates/src-tauri/src/shortcuts.rs), often before this page exists, so the
// request waits there. The page looks for it on start, on "open-request" (sent
// until the page has opened it) and on coming back. Looking doesn't take it:
// iOS can be waking the page just then, and an answer that got lost left Keel
// open without the add card.
import type { Filter, Label, OpenRequest, Project, ViewPlace } from "../bindings";
import { invoke } from "../ipc/invoke";
import { watchOutside } from "./outsideChanges";
import type { View } from "./view";

/** Calls `onRequest` once with each page asked for; returns the stop function. */
export function watchOpenRequests(onRequest: (r: OpenRequest) => void): () => void {
  let stopped = false;
  let last = 0;
  const look = () => {
    invoke("open_request", {}).then(
      (r) => {
        if (r === null || stopped || r.id === last) return;
        last = r.id;
        onRequest(r);
      },
      (e) => console.error(`open request: ${e}`),
    );
  };
  look();
  const stop = watchOutside("open-request", look);
  return () => {
    stopped = true;
    stop();
  };
}

/** Tells Rust the page has opened request `id`, so it isn't asked again. */
export function openRequestDone(id: number): void {
  invoke("open_request_done", { id }).catch((e) => console.error(`open request: ${e}`));
}

/** The view of a page Rust names, or null when it's gone since. */
export function viewOf(
  place: ViewPlace,
  lists: { projects: Project[]; labels: Label[]; filters: Filter[] },
): View | null {
  switch (place.kind) {
    case "today":
    case "upcoming":
      return { kind: place.kind };
    case "project": {
      const p = lists.projects.find((x) => x.id === place.id);
      if (!p) return null;
      return p.is_inbox ? { kind: "inbox" } : { kind: "project", id: p.id, name: p.name };
    }
    case "label": {
      const l = lists.labels.find((x) => x.id === place.id);
      return l ? { kind: "label", name: l.name } : null;
    }
    case "filter": {
      const f = lists.filters.find((x) => x.id === place.id);
      return f ? { kind: "filter", id: f.id, name: f.name, query: f.query } : null;
    }
  }
}
