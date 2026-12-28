import AppIntents
import Foundation

// More of Keel's actions in Shortcuts and Siri, beside Add Task
// (AddTaskIntent.swift): get a page's tasks, complete one, open a page. Tasks
// come from Rust each time (keel_core::spoken); the pages to pick from are the
// widgets' (Shared/Pages.swift).

/// "Get Tasks": a page's tasks, for the shortcut's next actions.
struct GetTasksIntent: AppIntent {
  static let title: LocalizedStringResource = "Get Tasks"
  static let description = IntentDescription(
    "Gets the tasks on one of Keel’s pages, in the page’s order: Today, unless you choose another.",
    resultValueName: "Tasks")
  static let supportedModes: IntentModes = .background

  @Parameter(title: "Page", description: "Today, if you leave this empty.")
  var page: ListPage?

  static var parameterSummary: some ParameterSummary {
    Summary("Get the tasks in \(\.$page)")
  }

  func perform() async throws -> some IntentResult & ReturnsValue<[TaskEntity]> & ProvidesDialog {
    let answer = try await TaskRequest(kind: "page", page: page?.id ?? "today").send()
    return .result(value: answer.tasks.map(TaskEntity.init), dialog: "\(answer.line)")
  }
}

/// "Complete Task", for a task picked, named or handed on by Get Tasks. The
/// widgets' `CompleteTaskIntent` is another: it knows the date it showed.
struct CompleteTaskByNameIntent: AppIntent {
  static let title: LocalizedStringResource = "Complete Task"
  static let description = IntentDescription(
    "Completes a task in Keel. Its sub-tasks, repeat and streak follow the same rules as in the app. A repeating task that’s already done until its next date stays as it is."
  )
  static let supportedModes: IntentModes = .background

  @Parameter(title: "Task", requestValueDialog: "Which task?")
  var task: TaskEntity

  static var parameterSummary: some ParameterSummary {
    Summary("Complete \(\.$task)")
  }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let line = try await askKeel({ keel_finish_task($0, $1) }, task.id)
    return .result(dialog: "\(line)")
  }
}

/// "Open Page": Keel, on the page picked. The widgets' `OpenPageIntent` takes
/// a page's key, which nobody could pick.
struct ShowPageIntent: AppIntent {
  static let title: LocalizedStringResource = "Open Page"
  static let description = IntentDescription(
    "Opens Keel on Today, Upcoming, the Inbox, or one of your projects, labels or filters.")
  static let openAppWhenRun = true

  @Parameter(
    title: "Page", requestValueDialog: "Which page?", optionsProvider: PageChoices())
  var page: ListPage

  static var parameterSummary: some ParameterSummary {
    Summary("Open \(\.$page) in Keel")
  }

  func perform() async throws -> some IntentResult {
    keel_open_page(page.id, false)
    return .result()
  }
}

/// The widgets' pages without their default (Today): with one, iOS opens it and
/// never asks which page.
struct PageChoices: DynamicOptionsProvider {
  func results() async throws -> IntentItemCollection<ListPage> {
    try await ListPageQuery().suggestedEntities()
  }
}

// MARK: - Tasks

/// A task in a shortcut. As text it's the title.
struct TaskEntity: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Task"
  static let defaultQuery = TaskQuery()

  let id: String

  @Property(title: "Title")
  var title: String

  /// At midnight for a task without a time.
  @Property(title: "Date")
  var date: Date?

  @Property(title: "Project")
  var project: String?

  /// 1 is the highest, 4 is none.
  @Property(title: "Priority")
  var priority: Int

  @Property(title: "Is Overdue")
  var overdue: Bool

  /// Its date in Keel's words, and its project.
  private let note: String

  init(_ row: Row) {
    id = row.id
    note = [row.when, row.project].compactMap { $0 }.joined(separator: " · ")
    title = row.title
    date = row.due.flatMap(Self.date)
    project = row.project
    priority = row.priority
    overdue = row.overdue
  }

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(title)", subtitle: "\(note)")
  }

  /// Keel's `YYYY-MM-DD` or `YYYY-MM-DDTHH:MM:SS`, where the phone is.
  private static func date(_ due: String) -> Date? {
    let parts = due.prefix(19).split { "-T:".contains($0) }.compactMap { Int($0) }
    guard parts.count >= 3 else { return nil }
    let time = parts.count >= 5
    return Calendar(identifier: .gregorian).date(
      from: DateComponents(
        year: parts[0], month: parts[1], day: parts[2],
        hour: time ? parts[3] : 0, minute: time ? parts[4] : 0))
  }
}

struct TaskQuery: EntityStringQuery {
  func entities(for ids: [String]) async throws -> [TaskEntity] {
    let found = try await tasks(TaskRequest(kind: "ids", ids: ids))
    return ids.compactMap { id in found.first { $0.id == id } }
  }

  func entities(matching text: String) async throws -> [TaskEntity] {
    try await tasks(TaskRequest(kind: "matching", text: text))
  }

  func suggestedEntities() async throws -> [TaskEntity] {
    try await tasks(TaskRequest(kind: "open"))
  }

  private func tasks(_ request: TaskRequest) async throws -> [TaskEntity] {
    try await request.send().tasks.map(TaskEntity.init)
  }
}

/// What to ask Rust for: `TaskRequest` in keel_core::spoken.
struct TaskRequest: Encodable {
  let kind: String
  var page: String?
  var ids: [String]?
  var text: String?

  struct Answer: Decodable {
    let line: String
    let tasks: [Row]
  }

  func send() async throws -> Answer {
    let request = String(decoding: try JSONEncoder().encode(self), as: UTF8.self)
    let answer = try await askKeel({ keel_tasks($0, $1) }, request)
    return try JSONDecoder().decode(Answer.self, from: Data(answer.utf8))
  }
}
