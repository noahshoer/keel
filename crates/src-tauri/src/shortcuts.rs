//! What Apple's Shortcuts, Siri and Keel's widgets call (iOS). The Swift
//! actions are in `gen/apple/Sources/keel/` (`AddTaskIntent.swift`,
//! `TaskActions.swift`) and `gen/apple/Shared/WidgetActions.swift`; they run in this process and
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
use keel_core::spoken::{AddRequest, TaskRequest};
use keel_service::AppService;
use tauri::{AppHandle, Emitter, Manager};

/// Tells the page that tasks changed outside it (`web/src/app/outsideChanges.ts`).
const CHANGED: &str = "tasks-changed";

/// Tells the page that a widget asked for a page (`web/src/app/openRequest.ts`).
const OPEN: &str = "open-request";

/// How often, and how many times, the page is told until it has opened the page.
const OPEN_TELL_EVERY: Duration = Duration::from_millis(100);
const OPEN_TELLS: u32 = 100;

/// How long an action waits for Keel to start. iOS gives it about 30 seconds.
const START_WAIT: Duration = Duration::from_secs(15);

/// Said when Keel didn't start in time.
const SLOW_START: &str = "Keel took too long to start. Try again.";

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

fn add_task(request: &str) -> Result<String, String> {
    let request: AddRequest = serde_json::from_str(request).map_err(|e| e.to_string())?;
    let app = started().ok_or(SLOW_START)?;
    let line = app.state::<AppService>().add_from_shortcut(&request)?;
    changed(&app);
    Ok(line)
}

/// What a shortcut has to ask for before it adds, as JSON both ways.
fn add_asks(request: &str) -> Result<String, String> {
    let request: AddRequest = serde_json::from_str(request).map_err(|e| e.to_string())?;
    let app = started().ok_or(SLOW_START)?;
    let asks = app.state::<AppService>().shortcut_asks(&request)?;
    serde_json::to_string(&asks).map_err(|e| e.to_string())
}

/// The sections to pick from, as JSON.
fn sections(project: &str) -> Result<String, String> {
    let app = started().ok_or(SLOW_START)?;
    let sections = app.state::<AppService>().shortcut_sections(project)?;
    serde_json::to_string(&sections).map_err(|e| e.to_string())
}

/// What follows a change made outside the page.
fn changed(app: &AppHandle) {
    // The widgets and controls first: a control waits for its new state.
    crate::widget::update(app);
    crate::notifications::resync(app);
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

/// The tasks a shortcut asks for, as JSON both ways.
fn tasks(request: &str) -> Result<String, String> {
    let request: TaskRequest = serde_json::from_str(request).map_err(|e| e.to_string())?;
    let app = started().ok_or(SLOW_START)?;
    let answer = app.state::<AppService>().shortcut_tasks(&request)?;
    serde_json::to_string(&answer).map_err(|e| e.to_string())
}

/// One completion at a time: a double tap must find the first one's change.
static COMPLETING: Mutex<()> = Mutex::new(());

/// Completes a task from a shortcut or a control and says so.
fn finish_task(id: &str) -> Result<String, String> {
    let app = started().ok_or(SLOW_START)?;
    let _one_at_a_time = COMPLETING.lock().map_err(|e| e.to_string())?;
    let line = app
        .state::<AppService>()
        .complete_from_shortcut(&Id::from(id))?;
    changed(&app);
    Ok(line)
}

/// Completes a task from a widget, which shows it with the date `due`.
fn complete_task(id: &str, due: Option<&str>) -> Result<bool, String> {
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
    let id = crate::widget::request_open(place, add);
    // A page that isn't running yet finds the request when it starts. One that
    // iOS is just waking can miss a single event, so it's told until it answers.
    std::thread::spawn(move || {
        for _ in 0..OPEN_TELLS {
            let app = APP.lock().ok().and_then(|app| app.clone());
            if let Some(app) = app {
                tell(&app, OPEN);
            }
            std::thread::sleep(OPEN_TELL_EVERY);
            if !crate::widget::is_waiting(id) {
                return;
            }
        }
        crate::diag::log("widget", "open page: the page hasn't answered");
    });
    Ok(())
}

/// Adds the task a shortcut asks for with `request` (JSON,
/// [`keel_core::spoken::AddRequest`]) and returns the sentence to answer with; `added`
/// says whether it worked. Free the sentence with [`keel_free_text`].
///
/// # Safety
/// `request` must be a NUL-terminated string and `added` a valid pointer.
#[no_mangle]
pub unsafe extern "C" fn keel_add_task(request: *const c_char, added: *mut bool) -> *mut c_char {
    let request = CStr::from_ptr(request).to_string_lossy();
    let result = add_task(&request);
    crate::diag::log(
        "shortcuts",
        if result.is_ok() {
            "add task: added"
        } else {
            "add task: not added"
        },
    );
    answer(result, added)
}

/// What to ask for before adding `request` (the same JSON), as JSON
/// ([`keel_core::spoken::AddAsks`]); when `ok` is false, a sentence that says
/// why it can't be added. Free it with [`keel_free_text`].
///
/// # Safety
/// `request` must be a NUL-terminated string and `ok` a valid pointer.
#[no_mangle]
pub unsafe extern "C" fn keel_add_asks(request: *const c_char, ok: *mut bool) -> *mut c_char {
    answer(add_asks(&CStr::from_ptr(request).to_string_lossy()), ok)
}

/// The sections of the project with the page key `project`, or all of them for
/// an empty one, as JSON ([`keel_core::spoken::SectionChoice`]s). Free it with
/// [`keel_free_text`].
///
/// # Safety
/// `project` must be a NUL-terminated string and `ok` a valid pointer.
#[no_mangle]
pub unsafe extern "C" fn keel_sections(project: *const c_char, ok: *mut bool) -> *mut c_char {
    answer(sections(&CStr::from_ptr(project).to_string_lossy()), ok)
}

/// Hands Swift what was asked for, or the sentence that says why not.
///
/// # Safety
/// `ok` must be a valid pointer.
unsafe fn answer(result: Result<String, String>, ok: *mut bool) -> *mut c_char {
    *ok = result.is_ok();
    let line = result.unwrap_or_else(|problem| problem);
    // A NUL can't come out of a C string, but a title could hold one some day.
    CString::new(line.replace('\0', ""))
        .unwrap_or_default()
        .into_raw()
}

/// The tasks a shortcut asks for with `request` (JSON,
/// [`keel_core::spoken::TaskRequest`]), as JSON
/// ([`keel_core::spoken::TaskAnswer`]); when `ok` is false, a sentence that says
/// why not. Free it with [`keel_free_text`].
///
/// # Safety
/// `request` must be a NUL-terminated string and `ok` a valid pointer.
#[no_mangle]
pub unsafe extern "C" fn keel_tasks(request: *const c_char, ok: *mut bool) -> *mut c_char {
    let result = tasks(&CStr::from_ptr(request).to_string_lossy());
    if result.is_err() {
        crate::diag::log("shortcuts", "tasks: none given");
    }
    answer(result, ok)
}

/// Completes the task `id` from a shortcut and returns the sentence to answer
/// with; `ok` says whether it is done. Free the sentence with [`keel_free_text`].
///
/// # Safety
/// `id` must be a NUL-terminated string and `ok` a valid pointer.
#[no_mangle]
pub unsafe extern "C" fn keel_finish_task(id: *const c_char, ok: *mut bool) -> *mut c_char {
    let result = finish_task(&CStr::from_ptr(id).to_string_lossy());
    crate::diag::log(
        "shortcuts",
        if result.is_ok() {
            "complete task: done"
        } else {
            "complete task: not done"
        },
    );
    answer(result, ok)
}

/// Frees a text from this module.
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
