import AppIntents
import Foundation

// What tapping a widget or a control does. Both targets compile this file: the widget needs
// the types to draw its buttons, and iOS runs them in Keel's own process,
// starting it when it's closed, because only Keel can open its database. There
// Rust does the work (crates/src-tauri/src/shortcuts.rs).

/// Completes the task whose circle was tapped.
struct CompleteTaskIntent: AppIntent {
  static let title: LocalizedStringResource = "Complete Task"
  static let isDiscoverable = false
  /// `.foreground(.dynamic)` is what makes iOS run it in Keel and not in the
  /// widget; Keel never asks to come to the front. `LiveActivityIntent` does
  /// that too, but iOS then waits 3 seconds for a Live Activity before it
  /// redraws the widget.
  static let supportedModes: IntentModes = [.background, .foreground(.dynamic)]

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
        Self.queue.async {
          let before = SharedFile.pages.read()
          if keel_complete_task(id, due), let before {
            Completed.add(Completed.key(id, due), before: before)
          }
          done.resume()
        }
      }
    #endif
    return .result()
  }

  #if !KEEL_WIDGET
    /// One at a time, so each finds the pages the last one left.
    private static let queue = DispatchQueue(label: "com.nshoe.keel.complete", qos: .userInitiated)
  #endif
}

/// Completes the task a control is set to. One that's done for now stays as it
/// is, so a second tap can't complete the next occurrence.
struct FinishTaskIntent: AppIntent {
  static let title: LocalizedStringResource = "Finish Task"
  static let isDiscoverable = false
  /// In Keel, as for `CompleteTaskIntent`.
  static let supportedModes: IntentModes = [.background, .foreground(.dynamic)]

  @Parameter(title: "Task")
  var id: String

  init() {}

  init(id: String) { self.id = id }

  func perform() async throws -> some IntentResult {
    #if !KEEL_WIDGET
      _ = try await askKeel({ keel_finish_task($0, $1) }, id)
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
