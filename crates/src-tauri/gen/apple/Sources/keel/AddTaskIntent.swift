import AppIntents
import Foundation

// Keel's actions in Apple's Shortcuts app and Siri. They live in the app
// target, not a Swift package: Xcode only offers a shortcut whose action is in
// the same target. iOS runs them in Keel's own process, starting it in the
// background when it's closed, and Rust does the work
// (crates/src-tauri/src/shortcuts.rs).

/// "Add Task": a name, read the way Keel's own add field reads it, and a field
/// for each thing someone building a shortcut may want to set. What neither says
/// about the project, the due date and the priority, it asks for, in Siri too,
/// unless the shortcut turns that off.
struct AddTaskIntent: AppIntent {
  static let title: LocalizedStringResource = "Add Task"
  static let description = IntentDescription(
    "Adds a task to Keel and asks for its project, due date and priority when they aren’t set. They’re also understood in the task’s name, as in “Call mom tomorrow 5pm p1 #Family”. Any lines after the first become the description."
  )
  static let supportedModes: IntentModes = .background

  @Parameter(title: "Task Name", requestValueDialog: "What’s the task?")
  var text: String

  @Parameter(title: "Project", requestValueDialog: "Which project?")
  var project: ProjectChoice?

  @Parameter(title: "Description", requestValueDialog: "What’s the description?")
  var notes: String?

  @Parameter(title: "Section", requestValueDialog: "Which section?")
  var section: SectionChoice?

  @Parameter(title: "Due Date", kind: .date, requestValueDialog: "Which day?")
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

  /// What someone answers when asked when it's due: a date picker couldn't take
  /// a time, a repeat or "no date".
  @Parameter(
    title: "Due in Words",
    description:
      "All in one, such as “tomorrow 5pm”, “every weekday 8am” or “no date”. The fields above win over it.",
    requestValueDialog: "When is it due?")
  var due: String?

  @Parameter(
    title: "Ask for What’s Missing",
    description: "Asks for the project, due date and priority when they aren’t set.",
    default: true)
  var asking: Bool

  /// Every parameter is here: `requestValue` fails for one that isn't.
  static var parameterSummary: some ParameterSummary {
    Summary("Add \(\.$text) in \(\.$project)") {
      \.$notes
      \.$section
      \.$date
      \.$time
      \.$repeats
      \.$priority
      \.$deadline
      \.$labels
      \.$due
      \.$asking
    }
  }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let unread = asking ? try await askForMissing() : nil
    var line = try await askKeel({ keel_add_task($0, $1) }, request())
    if let unread { line += " It has no date, because I didn’t get “\(unread)”." }
    return .result(dialog: "\(line)")
  }

  /// What's missing is Rust's to say: the name may have it already. Returns a
  /// due date it gave up on.
  private func askForMissing() async throws -> String? {
    let asks = try await self.asks()
    if asks.project {
      project = try await $project.requestValue("Which project?")
    }
    if asks.due {
      due = try await answer("When is it due? You can say “no date”.")
    }
    // Siri can mishear. It's asked again twice, and then the task is added
    // without a date, so it isn't lost over it.
    var unread: String?
    for attempt in 0...2 where try await self.asks().due_unread {
      if attempt == 2 {
        unread = due
        due = "no date"
      } else {
        due = try await answer(
          "I didn’t get “\(due ?? "")”. Try “tomorrow 5 PM”, “every weekday” or “no date”.")
      }
    }
    if asks.priority {
      priority = try await $priority.requestValue("Which priority?")
    }
    return unread
  }

  /// An answer left empty means no date.
  private func answer(_ question: IntentDialog) async throws -> String {
    let said = try await $due.requestValue(question)
    return said.allSatisfy(\.isWhitespace) ? "no date" : said
  }

  private func asks() async throws -> AddAsks {
    let asks = try await askKeel({ keel_add_asks($0, $1) }, request())
    return try JSONDecoder().decode(AddAsks.self, from: Data(asks.utf8))
  }

  private func request() throws -> String {
    let request = AddRequest(
      text: text, description: notes ?? "", project: project?.id ?? "",
      section: section?.id ?? "", labels: labels?.map(\.id) ?? [], due: due ?? "",
      date: Self.day(date), time: Self.clock(time), repeat: repeats ?? "",
      deadline: Self.day(deadline), priority: priority?.rawValue)
    return String(decoding: try JSONEncoder().encode(request), as: UTF8.self)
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
  let section: String
  let labels: [String]
  let due: String
  let date: String
  let time: String
  let `repeat`: String
  let deadline: String
  let priority: Int?
}

/// What to ask for first: `AddAsks` in keel_core::spoken.
private struct AddAsks: Decodable {
  let project: Bool
  let due: Bool
  let due_unread: Bool
  let priority: Bool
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

/// A section of the project picked, or of any project before one is.
struct SectionChoice: AppEntity, Decodable {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Section"
  static let defaultQuery = SectionChoiceQuery()

  let id: String
  let name: String
  let project: String

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(project)")
  }
}

struct SectionChoiceQuery: EntityStringQuery {
  @IntentParameterDependency<AddTaskIntent>(\.$project)
  var task

  func entities(for ids: [String]) async throws -> [SectionChoice] {
    try await sections(of: nil).filter { ids.contains($0.id) }
  }

  func entities(matching text: String) async throws -> [SectionChoice] {
    named(text, in: try await suggestedEntities(), \.name)
  }

  func suggestedEntities() async throws -> [SectionChoice] {
    let project: ProjectChoice? = task?.project
    return try await sections(of: project)
  }

  /// Sections aren't in the widgets' file, so Rust gives them.
  private func sections(of project: ProjectChoice?) async throws -> [SectionChoice] {
    let found = try await askKeel({ keel_sections($0, $1) }, project?.id ?? "")
    return try JSONDecoder().decode([SectionChoice].self, from: Data(found.utf8))
  }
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

/// Not a string query: with one, a tap in Shortcuts wants text, not a choice.
struct LabelChoiceQuery: EntityQuery {
  private var all: [LabelChoice] {
    Pages.load().pages.filter { $0.group == .label }.map(LabelChoice.init)
  }

  func entities(for ids: [String]) async throws -> [LabelChoice] {
    all.filter { ids.contains($0.id) }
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
