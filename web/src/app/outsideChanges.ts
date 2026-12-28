// Tells the screens when tasks changed without them: Shortcuts and Siri add
// tasks in Rust (crates/src-tauri/src/shortcuts.rs), which then sends
// "tasks-changed". iOS may have the page frozen at that moment and the event
// could be lost, so coming back to the page reloads as well.

/** Calls `onChange` on Rust's `event` and on coming back to the page; returns the stop function. */
export function watchOutside(event: string, onChange: () => void): () => void {
  let stopped = false;
  let unlisten: (() => void) | undefined;
  window.__TAURI__?.event
    ?.listen(event, onChange)
    .then((stop) => {
      if (stopped) stop();
      else unlisten = stop;
    })
    .catch((e) => console.error(`${event}: ${e}`));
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

/** Calls `onChange` when tasks may have changed outside the page; returns the stop function. */
export const watchOutsideChanges = (onChange: () => void): (() => void) =>
  watchOutside("tasks-changed", onChange);
