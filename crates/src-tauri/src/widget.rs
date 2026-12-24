//! Leaves the Today widget what it shows (iOS). The widget is a separate
//! program that can't open `keel.db`, so after each change Keel writes the
//! next days (`AppService::widget_days`) to a file both can read, and asks iOS
//! to redraw the widget (`Widget.swift` in keel-ios). Elsewhere this does
//! nothing.

use tauri::{AppHandle, Runtime};

/// Call after anything that can change Today. It waits for Swift, so a
/// command that calls it must be async (as with `notifications::resync`).
#[cfg(target_os = "ios")]
pub fn update<R: Runtime>(app: &AppHandle<R>) {
    use keel_service::AppService;
    use std::sync::Mutex;
    use tauri::Manager;

    // One at a time, so an older reading never lands on a newer one.
    static SAVING: Mutex<()> = Mutex::new(());
    let _one_at_a_time = SAVING.lock().expect("widget lock");

    // iOS can bring the app forward before `setup` has opened the database,
    // which then updates the widget itself.
    let Some(svc) = app.try_state::<AppService>() else {
        return;
    };
    let days = match svc.widget_days() {
        Ok(days) => days,
        Err(e) => return crate::diag::log("widget", &format!("reading the days failed: {e}")),
    };
    if let Err(e) = tauri_plugin_keel_ios::save_widget(app, &days) {
        crate::diag::log("widget", &format!("saving failed: {e}"));
    }
}

/// Keel came to the front: the days move on even when no task changed, and a
/// week without a change would leave the widget with none.
pub fn on_event<R: Runtime>(app: &AppHandle<R>, event: &tauri::RunEvent) {
    if cfg!(target_os = "ios") && matches!(event, tauri::RunEvent::Resumed) {
        let app = app.clone();
        std::thread::spawn(move || update(&app));
    }
}

#[cfg(not(target_os = "ios"))]
pub fn update<R: Runtime>(_app: &AppHandle<R>) {}
