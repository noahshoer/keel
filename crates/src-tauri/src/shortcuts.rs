//! What Apple's Shortcuts, Siri and Keel's widgets call (iOS). The Swift
//! actions are in `gen/apple/Sources/keel/AddTaskIntent.swift` and
//! `gen/apple/Shared/WidgetActions.swift`; they run in this process and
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

use keel_core::arrange::ViewPlace;
use keel_core::ids::Id;
use keel_core::widget::OpenRequest;
use keel_service::AppService;
use tauri::{AppHandle, Emitter, Manager};

/// Tells the page that tasks changed outside it (`web/src/app/outsideChanges.ts`).
const CHANGED: &str = "tasks-changed";

/// Tells the page that a widget asked for a page (`web/src/app/openRequest.ts`).
const OPEN: &str = "open-request";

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
    changed(&app);
    Ok(line)
}

/// What follows a change made outside the page.
fn changed(app: &AppHandle) {
    crate::notifications::resync(app);
    crate::widget::update(app);
    tell(app, CHANGED);
}

fn tell(app: &AppHandle, event: &str) {
    if let Err(e) = app.emit(event, ()) {
        crate::diag::log(
            "shortcuts",
            &format!("telling the page {event} failed: {e}"),
        );
    }
}

/// Completes a task from a widget, which shows it with the date `due`.
fn complete_task(id: &str, due: Option<&str>) -> Result<bool, String> {
    // One at a time: a double tap must find the first one's change.
    static COMPLETING: Mutex<()> = Mutex::new(());
    let app = started().ok_or("Keel took too long to start")?;
    let _one_at_a_time = COMPLETING.lock().map_err(|e| e.to_string())?;
    let completed = app
        .state::<AppService>()
        .complete_from_widget(&Id::from(id), due)
        .map_err(|e| e.to_string())?;
    // Also when it did nothing: the widget showed something out of date. Its
    // file goes before the reminders, which nobody is watching.
    crate::widget::update(&app);
    crate::notifications::resync(&app);
    tell(&app, CHANGED);
    Ok(completed)
}

/// Opens a page the widget names by its key, with the add card if `add`.
fn open_page(key: &str, add: bool) -> Result<(), String> {
    let place = ViewPlace::from_key(key).ok_or("unknown page")?;
    crate::widget::request_open(OpenRequest { place, add });
    // A page that isn't running yet takes the request when it starts.
    if let Some(app) = APP.lock().map_err(|e| e.to_string())?.as_ref() {
        tell(app, OPEN);
    }
    Ok(())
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

/// Completes the task `id` from a widget that showed it with the date `due`
/// (null for none), unless it has changed since. Returns whether it did.
///
/// # Safety
/// `id` must be a NUL-terminated string, and `due` one or null.
#[no_mangle]
pub unsafe extern "C" fn keel_complete_task(id: *const c_char, due: *const c_char) -> bool {
    let id = CStr::from_ptr(id).to_string_lossy();
    let due = (!due.is_null()).then(|| CStr::from_ptr(due).to_string_lossy());
    let result = complete_task(&id, due.as_deref());
    let said = match &result {
        Ok(true) => "complete task: completed".to_string(),
        Ok(false) => "complete task: it had changed".to_string(),
        Err(e) => format!("complete task failed: {e}"),
    };
    crate::diag::log("widget", &said);
    result == Ok(true)
}

/// Shows the page `key` (`ViewPlace::key`), with the add card open if `add`.
/// Safe on the main thread: it doesn't wait for Keel to start.
///
/// # Safety
/// `key` must be a NUL-terminated string.
#[no_mangle]
pub unsafe extern "C" fn keel_open_page(key: *const c_char, add: bool) {
    let key = CStr::from_ptr(key).to_string_lossy();
    if let Err(e) = open_page(&key, add) {
        crate::diag::log("widget", &format!("open page failed: {e}"));
    }
}
