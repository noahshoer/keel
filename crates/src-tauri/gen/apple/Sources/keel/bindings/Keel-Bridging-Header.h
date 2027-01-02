// The Rust functions Swift calls (crates/src-tauri/src/shortcuts.rs).
#pragma once

#include <stdbool.h>

/// Adds the task `request` describes (JSON, `AddRequest` in
/// keel_core::spoken) and returns the sentence to answer with; `added` says whether it worked. Waits for Keel to start, so
/// never call it on the main thread. Free the result with `keel_free_text`.
char *_Nonnull keel_add_task(const char *_Nonnull request, bool *_Nonnull added);

/// What to ask for before adding `request` (the same JSON), as `AddAsks` in
/// keel_core::spoken; when `ok` is false, a sentence that says why it can't be
/// added. Threads and freeing as for `keel_add_task`.
char *_Nonnull keel_add_asks(const char *_Nonnull request, bool *_Nonnull ok);

/// The sections of the project with the page key `project`, or all of them for
/// an empty one, as JSON (`SectionChoice` in keel_core::spoken). Threads and
/// freeing as for `keel_add_task`.
char *_Nonnull keel_sections(const char *_Nonnull project, bool *_Nonnull ok);

/// The tasks a shortcut asks for, as JSON both ways (`TaskRequest` and
/// `TaskAnswer` in keel_core::spoken); when `ok` is false, a sentence that says
/// why not. Threads and freeing as for `keel_add_task`.
char *_Nonnull keel_tasks(const char *_Nonnull request, bool *_Nonnull ok);

/// Completes the task `id` from a shortcut, unless it's already done, and
/// returns the sentence to answer with. Threads and freeing as for
/// `keel_add_task`.
char *_Nonnull keel_finish_task(const char *_Nonnull id, bool *_Nonnull ok);

/// Frees a text from the functions above.
void keel_free_text(char *_Nonnull text);

/// Completes the task `id` from a widget that showed it with the date `due`
/// (null for none), unless it has changed since, and returns whether it did.
/// The widgets' file is rewritten by then. Waits for Keel to start, so never
/// call it on the main thread.
bool keel_complete_task(const char *_Nonnull id, const char *_Nullable due);

/// Shows a page, named by its key (`ViewPlace::key`), with the add card open
/// if `add`. Doesn't wait: a page that isn't up yet opens there when it is.
void keel_open_page(const char *_Nonnull key, bool add);
