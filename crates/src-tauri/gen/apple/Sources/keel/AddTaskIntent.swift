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
    let answer = await Self.add(text)
    guard answer.added else { throw KeelProblem(line: answer.line) }
    return .result(dialog: "\(answer.line)")
  }

  /// Off the main thread: Rust may wait for Keel to finish starting there.
  private static func add(_ text: String) async -> (added: Bool, line: String) {
    await withCheckedContinuation { done in
      DispatchQueue.global(qos: .userInitiated).async {
        var added = false
        let line = keel_add_task(text, &added)
        defer { keel_free_text(line) }
        done.resume(returning: (added, String(cString: line)))
      }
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
  }
}
