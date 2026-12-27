import Foundation

/// The files Keel and the widgets share (the App Group's folder). The first is
/// written by keel-ios's Widget.swift, whose names must match these.
enum SharedFile: String {
  case pages = "pages.json"
  case completed = "completed.json"

  private var url: URL? {
    FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: "group.com.nshoe.keel")?
      .appendingPathComponent(rawValue)
  }

  func read() -> Data? { url.flatMap { try? Data(contentsOf: $0) } }

  func write(_ data: Data) {
    if let url { try? data.write(to: url, options: .atomic) }
  }
}

/// What was just completed from a widget, for its rows' exit. By the time a
/// widget is redrawn the task has gone from the pages, so Keel leaves the pages
/// as they were beside them.
struct Completed: Codable {
  /// When Keel completed each, by `Row.key`.
  var tasks: [String: Date]
  /// The pages before the first of them.
  var before: Data

  /// How long a widget still knows of a completed row.
  static let window: TimeInterval = 10

  static func key(_ id: String, _ due: String?) -> String { "\(id) \(due ?? "")" }

  /// What was completed within the window, or nil.
  static func load() -> Completed? {
    guard
      var completed = SharedFile.completed.read().flatMap({
        try? JSONDecoder().decode(Completed.self, from: $0)
      })
    else { return nil }
    completed.tasks = completed.tasks.filter { abs($0.value.timeIntervalSinceNow) < window }
    return completed.tasks.isEmpty ? nil : completed
  }

  /// Adds a task Keel has just completed. `before` is the pages until then.
  static func add(_ task: String, before: Data) {
    var completed = load() ?? Completed(tasks: [:], before: before)
    completed.tasks[task] = .now
    if let data = try? JSONEncoder().encode(completed) { SharedFile.completed.write(data) }
  }
}
