// The Rust functions Swift calls (crates/src-tauri/src/shortcuts.rs).
#pragma once

#include <stdbool.h>

/// Adds a task from `text` (quick add applied) and returns the sentence to
/// answer with; `added` says whether it worked. Waits for Keel to start, so
/// never call it on the main thread. Free the result with `keel_free_text`.
char *_Nonnull keel_add_task(const char *_Nonnull text, bool *_Nonnull added);

/// Frees a sentence from `keel_add_task`.
void keel_free_text(char *_Nonnull text);
