// The Rust functions Swift calls (crates/src-tauri/src/shortcuts.rs).
#pragma once

#include <stdbool.h>

/// Adds a task from `text` (quick add applied) and returns the sentence to
/// answer with; `added` says whether it worked. Waits for Keel to start, so
/// never call it on the main thread. Free the result with `keel_free_text`.
char *_Nonnull keel_add_task(const char *_Nonnull text, bool *_Nonnull added);

/// Frees a sentence from `keel_add_task`.
void keel_free_text(char *_Nonnull text);

/// Completes the task `id` from a widget that showed it with the date `due`
/// (null for none), unless it has changed since, and returns whether it did.
/// The widgets' file is rewritten by then. Waits for Keel to start, so never
/// call it on the main thread.
bool keel_complete_task(const char *_Nonnull id, const char *_Nullable due);

/// Shows a page, named by its key (`ViewPlace::key`), with the add card open
/// if `add`. Doesn't wait: a page that isn't up yet opens there when it is.
void keel_open_page(const char *_Nonnull key, bool add);
