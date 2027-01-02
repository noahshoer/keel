import AppIntents
import Foundation

// What Keel leaves for the widgets (keel_core::widget), and the page pickers
// made from it. The file is rewritten after every change (Widget.swift in
// keel-ios), and its fields are Rust's.

struct Pages: Decodable {
  var pages: [Page] = []
  /// The mark a completed circle fills with (Settings → Completion mark).
  var mark = "wave"
  /// What the Complete Task control can complete.
  var tasks: [ControlTask] = []

  private enum Key: CodingKey { case pages, mark, tasks }

  init(from decoder: Decoder) throws {
    let file = try decoder.container(keyedBy: Key.self)
    pages = try file.decode([Page].self, forKey: .pages)
    mark = try file.decodeIfPresent(String.self, forKey: .mark) ?? mark
    tasks = try file.decodeIfPresent([ControlTask].self, forKey: .tasks) ?? tasks
  }

  /// No pages if it can't be read.
  init(_ data: Data) {
    if let read = try? JSONDecoder().decode(Pages.self, from: data) { self = read }
  }

  /// What Keel left last: no pages before it has been opened.
  static func load() -> Pages { Pages(SharedFile.pages.read() ?? Data()) }
}

struct Page: Decodable {
  let id: String
  let name: String
  let group: Group
  let inbox: Bool
  let days: [Day]

  enum Group: String, Decodable, CaseIterable {
    case main, project, label, filter

    var title: LocalizedStringResource {
      switch self {
      case .main: "Keel"
      case .project: "Projects"
      case .label: "Labels"
      case .filter: "Filters"
      }
    }

    var symbol: String {
      switch self {
      case .main: "checklist"
      case .project: "number"
      case .label: "tag"
      case .filter: "line.3.horizontal.decrease"
      }
    }
  }
}

struct Day: Decodable {
  let date: String
  var count: Int
  var tasks: [Row]

  /// How many tasks Keel lists at most (`ROWS` in keel_core::widget).
  static let rows = 12

  /// This day with the tasks just completed still in their places, and which
  /// those are. `before` is the day as it was before the first of them.
  func keeping(_ completed: Completed, from before: Day?) -> (Day, Set<String>) {
    var day = self
    var done: Set<String> = []
    var next = 0
    for task in before?.tasks ?? [] {
      if let index = day.tasks.firstIndex(where: { $0.key == task.key }) {
        next = index + 1
      } else if completed.tasks[task.key] != nil {
        day.tasks.insert(task, at: next)
        done.insert(task.key)
        next += 1
      }
    }
    return (day, done)
  }

  /// Midnight at its start, where the phone is.
  var start: Date? {
    let parts = date.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return Calendar(identifier: .gregorian)
      .date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
  }
}

struct ControlTask: Decodable {
  let id: String
  let title: String
  let project: String?
  /// For a repeating task that's done for now, the day it's due again.
  let again: String?

  /// Whether it's done today, where the phone is.
  var done: Bool {
    guard let again else { return false }
    let now = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: .now)
    let day = again.split(separator: "-").compactMap { Int($0) }
    return [now.year ?? 0, now.month ?? 0, now.day ?? 0].lexicographicallyPrecedes(day)
  }
}

struct Row: Decodable, Identifiable {
  let id: String
  let title: String
  let priority: Int
  let due: String?
  let overdue: Bool
  let when: String?
  let project: String?

  /// The task on this date: a repeating task's next occurrence is another row.
  var key: String { Completed.key(id, due) }
}

// MARK: - Pickers

/// A page the task list can show: any of them.
struct ListPage: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Page"
  static let defaultQuery = ListPageQuery()

  let id: String
  let name: String
  let symbol: String

  init(_ page: Page) {
    id = page.id
    name = page.name
    symbol = page.group.symbol
  }

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", image: .init(systemName: symbol))
  }
}

struct ListPageQuery: EntityQuery {
  func entities(for ids: [String]) async throws -> [ListPage] {
    Pages.load().pages.filter { ids.contains($0.id) }.map(ListPage.init)
  }

  func suggestedEntities() async throws -> IntentItemCollection<ListPage> {
    sections(Pages.load().pages, of: Page.Group.allCases, ListPage.init)
  }

  func defaultResult() async -> ListPage? {
    Pages.load().pages.first { $0.id == "today" }.map(ListPage.init)
  }
}

/// A page the Add Task widget can add to: one a new task takes its project,
/// label or date from.
struct AddPage: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Place"
  static let defaultQuery = AddPageQuery()

  let id: String
  let name: String
  let symbol: String

  init(_ page: Page) {
    id = page.id
    name = page.name
    symbol = page.group.symbol
  }

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", image: .init(systemName: symbol))
  }
}

struct AddPageQuery: EntityQuery {
  func entities(for ids: [String]) async throws -> [AddPage] {
    Pages.load().pages.filter { ids.contains($0.id) }.map(AddPage.init)
  }

  func suggestedEntities() async throws -> IntentItemCollection<AddPage> {
    let pages = Pages.load().pages.filter { $0.id != "upcoming" }
    return sections(pages, of: [.main, .project, .label], AddPage.init)
  }

  func defaultResult() async -> AddPage? {
    Pages.load().pages.first { $0.inbox }.map(AddPage.init)
  }
}

/// The pages under their groups' headings, leaving out empty groups.
private func sections<Entity: AppEntity>(
  _ pages: [Page], of groups: [Page.Group], _ entity: (Page) -> Entity
) -> IntentItemCollection<Entity> {
  let sections = groups.compactMap { group -> IntentItemSection<Entity>? in
    let items = pages.filter { $0.group == group }.map(entity)
    guard !items.isEmpty else { return nil }
    return IntentItemSection(group.title, items: items.map { IntentItem($0) })
  }
  return IntentItemCollection(sections: sections)
}
