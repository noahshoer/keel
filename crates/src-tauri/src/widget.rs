//! Leaves the widgets what they show (iOS). A widget is a separate program
//! that can't open `keel.db`, so after each change Keel writes every page for
//! the next days (`AppService::widget_pages`) to a file both can read, and
//! asks iOS to redraw the widgets (`Widget.swift` in keel-ios). Elsewhere
//! writing does nothing.
//!
//! It also keeps the page a widget asked for until the page takes it
//! (`take_open_request`).

use std::sync::Mutex;

use keel_core::widget::OpenRequest;
use keel_service::AppService;
use tauri::{AppHandle, Runtime};

use crate::args::{NoArgs, SetCompletionMarkArgs};

static OPEN: Mutex<Option<OpenRequest>> = Mutex::new(None);

/// Remembers the page a widget asked for. The page may not be running yet, so
/// it takes the request when it can.
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
pub fn request_open(request: OpenRequest) {
    *OPEN.lock().expect("open request lock") = Some(request);
}

/// The page a widget asked for since the last call, if any.
#[tauri::command(rename_all = "snake_case")]
pub fn take_open_request(_args: NoArgs) -> Option<OpenRequest> {
    OPEN.lock().expect("open request lock").take()
}

/// The completion mark the page uses, so the widgets' circles fill with it
/// too. The page keeps the choice and says so at start and on each change.
#[tauri::command(rename_all = "snake_case")]
pub async fn set_completion_mark<R: Runtime>(
    args: SetCompletionMarkArgs,
    app: AppHandle<R>,
    state: tauri::State<'_, AppService>,
) -> Result<(), String> {
    if state
        .set_completion_mark(args.mark)
        .map_err(|e| e.to_string())?
    {
        update_soon(&app);
    }
    Ok(())
}

/// Call after anything that can change a page. It waits for Swift, so a
/// command that calls it must be async (as with `notifications::resync`).
#[cfg(target_os = "ios")]
pub fn update<R: Runtime>(app: &AppHandle<R>) {
    use tauri::Manager;

    // One at a time, so an older reading never lands on a newer one.
    static SAVING: Mutex<()> = Mutex::new(());
    let _one_at_a_time = SAVING.lock().expect("widget lock");

    // iOS can bring the app forward before `setup` has opened the database,
    // which then updates the widget itself.
    let Some(svc) = app.try_state::<AppService>() else {
        return;
    };
    let pages = match svc.widget_pages() {
        Ok(pages) => pages,
        Err(e) => return crate::diag::log("widget", &format!("reading the pages failed: {e}")),
    };
    if let Err(e) = tauri_plugin_keel_ios::save_widget(app, &pages) {
        crate::diag::log("widget", &format!("saving failed: {e}"));
    }
}

/// [`update`] on a thread of its own, for a change made in Keel: working out
/// every page takes a moment, and the screen shouldn't wait for it. Of several
/// quick changes only the last is written.
pub fn update_soon<R: Runtime>(app: &AppHandle<R>) {
    use std::sync::atomic::{AtomicU64, Ordering};
    static ASKED: AtomicU64 = AtomicU64::new(0);

    if cfg!(target_os = "ios") {
        let mine = ASKED.fetch_add(1, Ordering::SeqCst) + 1;
        let app = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(100));
            if ASKED.load(Ordering::SeqCst) == mine {
                update(&app);
            }
        });
    }
}

/// Keel came to the front: the days move on even when no task changed, and a
/// week without a change would leave the widget with none.
pub fn on_event<R: Runtime>(app: &AppHandle<R>, event: &tauri::RunEvent) {
    if cfg!(target_os = "ios") && matches!(event, tauri::RunEvent::Resumed) {
        update_soon(app);
    }
}

#[cfg(not(target_os = "ios"))]
pub fn update<R: Runtime>(_app: &AppHandle<R>) {}
