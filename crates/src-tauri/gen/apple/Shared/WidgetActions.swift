import AppIntents
import Foundation

// What tapping a widget does. Both targets compile this file: the widget needs
// the types to draw its buttons, and iOS runs them in Keel's own process,
// starting it when it's closed, because only Keel can open its database. There
// Rust does the work (crates/src-tauri/src/shortcuts.rs).

/// Completes the task whose circle was tapped. `LiveActivityIntent` is what
/// makes iOS run it in the app, in the background; Keel has no Live Activity.
struct CompleteTaskIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Complete Task"
  static let isDiscoverable = false

  @Parameter(title: "Task")
  var id: String

  /// The date the widget showed, so an out-of-date widget can't complete the
  /// next occurrence.
  @Parameter(title: "Date")
  var due: String?

  init() {}

  init(id: String, due: String?) {
    self.id = id
    self.due = due
  }

  func perform() async throws -> some IntentResult {
    #if !KEEL_WIDGET
      let (id, due) = (id, due)
      // Off the main thread: Rust may wait for Keel to finish starting there.
      // It has rewritten the widgets' file when it returns, and iOS then
      // redraws the widget.
      await withCheckedContinuation { done in
        DispatchQueue.global(qos: .userInitiated).async {
          keel_complete_task(id, due)
          done.resume()
        }
      }
    #endif
    return .result()
  }
}

/// Opens Keel on a page, with the add card open for the Add Task widget. Not a
/// link: when a link starts Keel, tao 0.37 never passes it on.
struct OpenPageIntent: AppIntent {
  static let title: LocalizedStringResource = "Open Page"
  static let isDiscoverable = false
  static let openAppWhenRun = true

  /// `ViewPlace::key`, such as "project:<id>".
  @Parameter(title: "Page")
  var page: String

  @Parameter(title: "Add a Task")
  var add: Bool

  init() {}

  init(page: String, add: Bool) {
    self.page = page
    self.add = add
  }

  func perform() async throws -> some IntentResult {
    #if !KEEL_WIDGET
      keel_open_page(page, add)
    #endif
    return .result()
  }
}
