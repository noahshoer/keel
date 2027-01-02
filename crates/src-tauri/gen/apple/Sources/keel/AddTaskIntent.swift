import AppIntents
import Foundation

// Keel's actions in Apple's Shortcuts app and Siri. They live in the app
// target, not a Swift package: Xcode only offers a shortcut whose action is in
// the same target. iOS runs them in Keel's own process, starting it in the
// background when it's closed, and Rust does the work
// (crates/src-tauri/src/shortcuts.rs).

/// "Add Task": one piece of text, read the way Keel's own add field reads it,
/// and a field for each thing a shortcut may want to set or ask for apart.
struct AddTaskIntent: AppIntent {
  static let title: LocalizedStringResource = "Add Task"
  static let description = IntentDescription(
    "Adds a task to Keel. Dates, times, repeats, priorities, and the names of your projects and labels are understood in the text, as in “Call mom tomorrow 5pm #Family”, or set them in the fields below, which win over the text. Any lines after the first become the description."
  )
  static let supportedModes: IntentModes = .background

  @Parameter(title: "Task", requestValueDialog: "What’s the task?")
  var text: String

  @Parameter(
    title: "Project", description: "The Inbox, if you leave this empty.",
    requestValueDialog: "Which project?")
  var project: ProjectChoice?

  @Parameter(title: "Date", kind: .date, requestValueDialog: "Which day?")
  var date: Date?

  @Parameter(
    title: "Time", description: "Today, if there’s no date.", kind: .time,
    requestValueDialog: "What time?")
  var time: Date?

  @Parameter(
    title: "Repeat", description: "In words, such as “every weekday” or “every 2 weeks”.",
    requestValueDialog: "How often?")
  var repeats: String?

  @Parameter(title: "Priority", requestValueDialog: "Which priority?")
  var priority: PriorityChoice?

  @Parameter(title: "Deadline", kind: .date, requestValueDialog: "What’s the deadline?")
  var deadline: Date?

  @Parameter(title: "Labels", requestValueDialog: "Which labels?")
  var labels: [LabelChoice]?

  @Parameter(title: "Description", requestValueDialog: "What’s the description?")
  var notes: String?

  static var parameterSummary: some ParameterSummary {
    Summary("Add \(\.$text) to Keel") {
      \.$project
      \.$date
      \.$time
      \.$repeats
      \.$priority
      \.$deadline
      \.$labels
      \.$notes
    }
  }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let request = AddRequest(
      text: text, description: notes ?? "", project: project?.id ?? "",
      labels: labels?.map(\.id) ?? [], date: Self.day(date), time: Self.clock(time),
      deadline: Self.day(deadline), priority: priority?.rawValue, repeat: repeats ?? "")
    let json = String(decoding: try JSONEncoder().encode(request), as: UTF8.self)
    let line = try await askKeel({ keel_add_task($0, $1) }, json)
    return .result(dialog: "\(line)")
  }

  /// `YYYY-MM-DD` where the phone is, or empty.
  private static func day(_ date: Date?) -> String {
    guard let date else { return "" }
    let at = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", at.year ?? 0, at.month ?? 0, at.day ?? 0)
  }

  /// `HH:MM` where the phone is, or empty.
  private static func clock(_ date: Date?) -> String {
    guard let date else { return "" }
    let at = Calendar(identifier: .gregorian).dateComponents([.hour, .minute], from: date)
    return String(format: "%02d:%02d", at.hour ?? 0, at.minute ?? 0)
  }
}

/// What to add: `AddRequest` in keel_core::spoken.
private struct AddRequest: Encodable {
  let text: String
  let description: String
  let project: String
  let labels: [String]
  let date: String
  let time: String
  let deadline: String
  let priority: Int?
  let `repeat`: String
}

enum PriorityChoice: Int, AppEnum {
  case one = 1
  case two, three, four

  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Priority"
  static let caseDisplayRepresentations: [PriorityChoice: DisplayRepresentation] = [
    .one: "Priority 1", .two: "Priority 2", .three: "Priority 3", .four: "Priority 4",
  ]
}

/// A project a task can go in, the Inbox included. Found by name too, so a
/// shortcut can hand on a text.
struct ProjectChoice: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Project"
  static let defaultQuery = ProjectChoiceQuery()

  let id: String
  let name: String
  let symbol: String

  init(_ page: Page) {
    id = page.id
    name = page.name
    symbol = page.inbox ? "tray" : page.group.symbol
  }

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", image: .init(systemName: symbol))
  }
}

struct ProjectChoiceQuery: EntityStringQuery {
  private var all: [ProjectChoice] {
    Pages.load().pages.filter { $0.inbox || $0.group == .project }.map(ProjectChoice.init)
  }

  func entities(for ids: [String]) async throws -> [ProjectChoice] {
    all.filter { ids.contains($0.id) }
  }

  func entities(matching text: String) async throws -> [ProjectChoice] {
    named(text, in: all, \.name)
  }

  func suggestedEntities() async throws -> [ProjectChoice] { all }
}

/// A label to put on a task.
struct LabelChoice: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Label"
  static let defaultQuery = LabelChoiceQuery()

  let id: String
  let name: String

  init(_ page: Page) {
    id = page.id
    name = page.name
  }

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(
      title: "\(name)", image: .init(systemName: Page.Group.label.symbol))
  }
}

struct LabelChoiceQuery: EntityStringQuery {
  private var all: [LabelChoice] {
    Pages.load().pages.filter { $0.group == .label }.map(LabelChoice.init)
  }

  func entities(for ids: [String]) async throws -> [LabelChoice] {
    all.filter { ids.contains($0.id) }
  }

  func entities(matching text: String) async throws -> [LabelChoice] {
    named(text, in: all, \.name)
  }

  func suggestedEntities() async throws -> [LabelChoice] { all }
}

/// The ones with `text` in their name, or only the one it names in full.
private func named<Choice>(_ text: String, in all: [Choice], _ name: (Choice) -> String) -> [Choice] {
  let exact = all.filter { name($0).localizedCaseInsensitiveCompare(text) == .orderedSame }
  return exact.isEmpty ? all.filter { name($0).localizedCaseInsensitiveContains(text) } : exact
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
