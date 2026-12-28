import AppIntents
import Foundation

// Keel's actions in Apple's Shortcuts app and Siri. They live in the app
// target, not a Swift package: Xcode only offers a shortcut whose action is in
// the same target. iOS runs them in Keel's own process, starting it in the
// background when it's closed, and Rust does the work
// (crates/src-tauri/src/shortcuts.rs).

/// "Add Task": one piece of text, read the way Keel's own add field reads it.
struct AddTaskIntent: AppIntent {
  static let title: LocalizedStringResource = "Add Task"
  static let description = IntentDescription(
    "Adds a task to Keel. Dates, times, repeats, priorities, and the names of your projects and labels are understood, as in “Call mom tomorrow 5pm #Family”. Any lines after the first become the description."
  )
  static let supportedModes: IntentModes = .background

  @Parameter(title: "Task", requestValueDialog: "What’s the task?")
  var text: String

  static var parameterSummary: some ParameterSummary {
    Summary("Add \(\.$text) to Keel")
  }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let line = try await askKeel({ keel_add_task($0, $1) }, text)
    return .result(dialog: "\(line)")
  }
}

/// Calls one of Rust's functions with a text and gives its answer, or throws
/// the sentence that says why not. Off the main thread: Rust may wait for Keel
/// to finish starting there.
func askKeel(
  _ function: @escaping @Sendable (UnsafePointer<CChar>, UnsafeMutablePointer<Bool>) ->
    UnsafeMutablePointer<CChar>, _ text: String
) async throws -> String {
  try await withCheckedThrowingContinuation { done in
    DispatchQueue.global(qos: .userInitiated).async {
      var ok = false
      let answer = function(text, &ok)
      defer { keel_free_text(answer) }
      let line = String(cString: answer)
      if ok { done.resume(returning: line) } else { done.resume(throwing: KeelProblem(line: line)) }
    }
  }
}

/// Why an action didn't work, in Rust's words. Shortcuts shows it, Siri says it.
struct KeelProblem: Error, CustomLocalizedStringResourceConvertible {
  let line: String
  var localizedStringResource: LocalizedStringResource { "\(line)" }
}

/// What Siri understands without any setup. Every phrase has to name the app.
struct KeelShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: AddTaskIntent(),
      phrases: [
        "Add a task in \(.applicationName)",
        "Add a task to \(.applicationName)",
        "Add a \(.applicationName) task",
        "New \(.applicationName) task",
      ],
      shortTitle: "Add Task",
      systemImageName: "plus.circle"
    )
    AppShortcut(
      intent: GetTasksIntent(),
      phrases: [
        "What’s due today in \(.applicationName)",
        "What are my \(.applicationName) tasks",
        "Get my \(.applicationName) tasks",
      ],
      shortTitle: "Today’s Tasks",
      systemImageName: "checklist"
    )
    AppShortcut(
      intent: CompleteTaskByNameIntent(),
      phrases: [
        "Complete a task in \(.applicationName)",
        "Complete a \(.applicationName) task",
        "Finish a \(.applicationName) task",
      ],
      shortTitle: "Complete Task",
      systemImageName: "checkmark.circle"
    )
    AppShortcut(
      intent: ShowPageIntent(),
      phrases: [
        "Open a page in \(.applicationName)",
        "Open a \(.applicationName) page",
      ],
      shortTitle: "Open Page",
      systemImageName: "rectangle.portrait.and.arrow.right"
    )
  }
}
