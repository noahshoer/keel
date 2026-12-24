//! What Apple's Shortcuts and Siri call (iOS). The Swift actions are in
//! `gen/apple/Sources/keel/AddTaskIntent.swift`; they run in this process and
//! reach Rust through the C functions here (declared in
//! `Sources/keel/bindings/Keel-Bridging-Header.h`).
//!
//! iOS may have just started Keel in the background to run an action, so a
//! call waits for `setup` to open the store. Never call these on the main
//! thread: `setup` runs there, and so does the Swift that re-planning
//! reminders waits for.

use std::ffi::{c_char, CStr, CString};
use std::sync::{Condvar, Mutex};
use std::time::Duration;

use keel_service::AppService;
use tauri::{AppHandle, Emitter, Manager};

/// Tells the page that tasks changed outside it (`web/src/app/outsideChanges.ts`).
const CHANGED: &str = "tasks-changed";

/// How long an action waits for Keel to start. iOS gives it about 30 seconds.
const START_WAIT: Duration = Duration::from_secs(15);

static APP: Mutex<Option<AppHandle>> = Mutex::new(None);
static STARTED: Condvar = Condvar::new();

/// The store is open and reminders can be planned: lets waiting actions run.
pub fn ready(app: &AppHandle) {
    *APP.lock().expect("shortcuts lock") = Some(app.clone());
    STARTED.notify_all();
}

fn started() -> Option<AppHandle> {
    let app = APP.lock().ok()?;
    let (app, _) = STARTED
        .wait_timeout_while(app, START_WAIT, |app| app.is_none())
        .ok()?;
    app.clone()
}

fn add_task(text: &str) -> Result<String, String> {
    let app = started().ok_or("Keel took too long to start. Try again.")?;
    let line = app.state::<AppService>().add_from_text(text)?;
    crate::notifications::resync(&app);
    crate::widget::update(&app);
    if let Err(e) = app.emit(CHANGED, ()) {
        crate::diag::log("shortcuts", &format!("telling the page failed: {e}"));
    }
    Ok(line)
}

/// Adds a task from `text` and returns the sentence to answer with; `added`
/// says whether it worked. Free the sentence with [`keel_free_text`].
///
/// # Safety
/// `text` must be a NUL-terminated string and `added` a valid pointer.
#[no_mangle]
pub unsafe extern "C" fn keel_add_task(text: *const c_char, added: *mut bool) -> *mut c_char {
    let text = CStr::from_ptr(text).to_string_lossy();
    let result = add_task(&text);
    crate::diag::log(
        "shortcuts",
        if result.is_ok() {
            "add task: added"
        } else {
            "add task: not added"
        },
    );
    *added = result.is_ok();
    let line = result.unwrap_or_else(|problem| problem);
    // A NUL can't come out of a C string, but a title could hold one some day.
    CString::new(line.replace('\0', ""))
        .unwrap_or_default()
        .into_raw()
}

/// Frees a sentence from [`keel_add_task`].
///
/// # Safety
/// `text` must come from this module and not be used again.
#[no_mangle]
pub unsafe extern "C" fn keel_free_text(text: *mut c_char) {
    drop(CString::from_raw(text));
}
