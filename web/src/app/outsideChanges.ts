// Tells the screens when tasks changed without them: Shortcuts and Siri add
// tasks in Rust (crates/src-tauri/src/shortcuts.rs), which then sends
// "tasks-changed". iOS may have the page frozen at that moment and the event
// could be lost, so coming back to the page reloads as well.

/** Calls `onChange` when tasks may have changed outside the page; returns the stop function. */
export function watchOutsideChanges(onChange: () => void): () => void {
  let stopped = false;
  let unlisten: (() => void) | undefined;
  window.__TAURI__?.event
    ?.listen("tasks-changed", onChange)
    .then((stop) => {
      if (stopped) stop();
      else unlisten = stop;
    })
    .catch((e) => console.error(`outside changes: ${e}`));
  const back = () => {
    if (document.visibilityState !== "hidden") onChange();
  };
  document.addEventListener("visibilitychange", back);
  return () => {
    stopped = true;
    unlisten?.();
    document.removeEventListener("visibilitychange", back);
  };
}
