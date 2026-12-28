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

/// What was just completed from a widget, so the rows below can rise: by the
/// time a widget is redrawn the task has gone from the pages, so Keel leaves the
/// pages as they were beside them. Tasks completed one after another are kept
/// together, because the list fades when its rows change.
struct Completed: Codable {
  /// When Keel completed each, by `Row.key`.
  var tasks: [String: Date]
  /// The pages before the first of them.
  var before: Data

  /// How long after the last one a widget still knows of the completed rows.
  static let window: TimeInterval = 10

  /// As many as are kept together: a widget has 12 rows and shows up to 4.
  private static let most = 8

  /// When the last one was completed.
  var last: Date { tasks.values.max() ?? .distantPast }

  static func key(_ id: String, _ due: String?) -> String { "\(id) \(due ?? "")" }

  /// What was completed last, or nil once that's longer ago than the window.
  static func load() -> Completed? {
    guard
      let completed = SharedFile.completed.read().flatMap({
        try? JSONDecoder().decode(Completed.self, from: $0)
      }), abs(completed.last.timeIntervalSinceNow) < window
    else { return nil }
    return completed
  }

  /// Adds a task Keel has just completed. `before` is the pages until then.
  static func add(_ task: String, before: Data) {
    var completed = load().flatMap { $0.tasks.count < most ? $0 : nil }
      ?? Completed(tasks: [:], before: before)
    completed.tasks[task] = .now
    if let data = try? JSONEncoder().encode(completed) { SharedFile.completed.write(data) }
  }
}
