import SwiftUI
import WidgetKit

// The Today widget. It only draws: Keel works out what Today reads on each of
// the next days (keel_core::widget) and leaves it in a shared file
// (Widget.swift in keel-ios), rewritten after every change.

// MARK: - What Keel left

struct Days: Decodable {
  let days: [Day]
}

struct Day: Decodable {
  let date: String
  let count: Int
  let tasks: [Row]
}

struct Row: Decodable, Identifiable {
  let id: String
  let title: String
  let priority: Int
  let overdue: Bool
  let when: String?
  let project: String?
}

enum Shared {
  /// The same names as in keel-ios's Widget.swift.
  static func days() -> [Day] {
    guard
      let folder = FileManager.default.containerURL(
        forSecurityApplicationGroupIdentifier: "group.com.nshoe.keel"),
      let data = try? Data(contentsOf: folder.appendingPathComponent("today.json"))
    else { return [] }
    return (try? JSONDecoder().decode(Days.self, from: data))?.days ?? []
  }

  /// Midnight at the start of `day` ("2026-12-23") where the phone is.
  static func start(of day: String) -> Date? {
    let parts = day.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    let calendar = Calendar(identifier: .gregorian)
    return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
  }
}

// MARK: - Timeline

struct TodayEntry: TimelineEntry {
  let date: Date
  /// Nil when Keel hasn't left anything for this date: it was never opened, or
  /// not for a week.
  let day: Day?
}

struct TodayProvider: TimelineProvider {
  func placeholder(in context: Context) -> TodayEntry {
    TodayEntry(date: .now, day: .sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
    completion(context.isPreview ? TodayEntry(date: .now, day: .sample) : entries()[0])
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
    // Keel asks for a new timeline when tasks change; until then each day's
    // entry takes over at its midnight.
    completion(Timeline(entries: entries(), policy: .never))
  }

  /// Now, then one entry per later day, then one past the last day.
  private func entries() -> [TodayEntry] {
    let today = Calendar(identifier: .gregorian).startOfDay(for: .now)
    let days = Shared.days().compactMap { day in Shared.start(of: day.date).map { ($0, day) } }
    let current = days.first { $0.0 == today }?.1
    var entries = [TodayEntry(date: .now, day: current)]
    for (start, day) in days where start > today {
      entries.append(TodayEntry(date: start, day: day))
    }
    if let last = days.last?.0, last >= today,
      let end = Calendar(identifier: .gregorian).date(byAdding: .day, value: 1, to: last)
    {
      entries.append(TodayEntry(date: end, day: nil))
    }
    return entries
  }
}

// MARK: - Look

/// Keel's colors (web/src/styles/app.css), light and dark.
enum Palette {
  static let page = color(0xF5F3F0, 0x1A1A1A)
  static let accent = color(0x1F6F55, 0x5CC7A2)
  static let muted = color(0x5A5A5A, 0xA8A8A8)
  static let p1 = color(0xB83328, 0xFF7A70)
  static let p2 = color(0xEB8909, 0xFF9A14)
  static let p3 = color(0x246FE0, 0x5297FF)

  static func priority(_ n: Int) -> Color {
    switch n {
    case 1: p1
    case 2: p2
    case 3: p3
    default: .secondary
    }
  }

  private static func color(_ light: UInt32, _ dark: UInt32) -> Color {
    Color(UIColor { $0.userInterfaceStyle == .dark ? rgb(dark) : rgb(light) })
  }

  private static func rgb(_ hex: UInt32) -> UIColor {
    UIColor(
      red: CGFloat(hex >> 16 & 0xFF) / 255, green: CGFloat(hex >> 8 & 0xFF) / 255,
      blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
  }
}

struct TodayView: View {
  @Environment(\.widgetFamily) private var family
  let entry: TodayEntry

  var body: some View {
    content.containerBackground(Palette.page, for: .widget)
  }

  @ViewBuilder private var content: some View {
    switch family {
    case .accessoryInline: Text(line)
    case .accessoryCircular: CircularView(day: entry.day)
    case .accessoryRectangular: RectangularView(day: entry.day, line: line)
    default: ListView(day: entry.day, wide: family != .systemSmall)
    }
  }

  private var line: String {
    guard let day = entry.day else { return "Open Keel" }
    switch day.count {
    case 0: return "Nothing due today"
    case 1: return "1 task today"
    default: return "\(day.count) tasks today"
    }
  }
}

/// The Home Screen sizes: a heading with the count, then as many tasks as fit.
struct ListView: View {
  let day: Day?
  let wide: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(alignment: .firstTextBaseline) {
        Text("Today").font(.headline).foregroundStyle(Palette.accent)
        Spacer()
        if let day, day.count > 0 {
          Text("\(day.count)").font(.headline).foregroundStyle(Palette.muted)
        }
      }
      .widgetAccentable()
      if let day {
        if day.tasks.isEmpty {
          message("Nothing due")
        } else {
          // The first of these that fits: large text shows fewer tasks, and
          // a task goes before the line that counts the rest. That line
          // only fits under four tasks when the rows move closer together.
          ViewThatFits(in: .vertical) {
            ForEach([4, 3, 2, 1], id: \.self) { limit in
              rows(day, limit: limit, counted: true)
              rows(day, limit: limit, counted: true, spacing: 3)
              rows(day, limit: limit, counted: false)
            }
          }
        }
      } else {
        message("Open Keel to see your tasks")
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private func rows(_ day: Day, limit: Int, counted: Bool, spacing: CGFloat = 7) -> some View {
    VStack(alignment: .leading, spacing: spacing) {
      ForEach(day.tasks.prefix(limit)) { TaskLine(task: $0, wide: wide) }
      if counted, day.count > limit {
        Text("+\(day.count - limit) more").font(.caption).foregroundStyle(Palette.muted)
      }
    }
  }

  private func message(_ text: String) -> some View {
    Text(text)
      .font(.subheadline)
      .foregroundStyle(Palette.muted)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .multilineTextAlignment(.center)
  }
}

struct TaskLine: View {
  let task: Row
  let wide: Bool

  var body: some View {
    HStack(spacing: 7) {
      Circle()
        .fill(Palette.priority(task.priority))
        .frame(width: 7, height: 7)
        .accessibilityHidden(true)
      Text(task.title).font(.subheadline).lineLimit(1).privacySensitive()
      if wide {
        Spacer(minLength: 4)
        if let note = task.when ?? task.project {
          Text(note)
            .font(.caption)
            .foregroundStyle(task.overdue ? Palette.p1 : Palette.muted)
            .lineLimit(1)
            .layoutPriority(1)
        }
      }
    }
    .accessibilityElement(children: .combine)
  }
}

/// Lock Screen, round: the count.
struct CircularView: View {
  let day: Day?

  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      if let day {
        VStack(spacing: -2) {
          Text("\(day.count)").font(.title2.bold()).minimumScaleFactor(0.6)
          Text("today").font(.caption2)
        }
      } else {
        Image(systemName: "checklist")
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(day.map { "\($0.count) due today" } ?? "Open Keel")
  }
}

/// Lock Screen, wide: the count and the first two tasks.
struct RectangularView: View {
  let day: Day?
  let line: String

  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(line).font(.headline).widgetAccentable()
      ForEach((day?.tasks ?? []).prefix(2)) {
        Text($0.title).font(.subheadline).lineLimit(1).privacySensitive()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

// MARK: - Widget

@main
struct KeelWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "today", provider: TodayProvider()) { TodayView(entry: $0) }
      .configurationDisplayName("Today")
      .description("Your tasks for today, overdue ones first.")
      .supportedFamilies([
        .systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline,
      ])
  }
}

extension Day {
  /// What the widget gallery shows.
  static let sample = Day(
    date: "", count: 4,
    tasks: [
      Row(id: "1", title: "Water the plants", priority: 4, overdue: true, when: "Yesterday", project: "Home"),
      Row(id: "2", title: "Send the invoice", priority: 1, overdue: false, when: "10 AM", project: "Work"),
      Row(id: "3", title: "Call mom", priority: 4, overdue: false, when: "5 PM", project: "Family"),
      Row(id: "4", title: "Read a chapter", priority: 3, overdue: false, when: nil, project: "Inbox"),
    ])
}

#Preview("Small", as: .systemSmall) {
  KeelWidget()
} timeline: {
  TodayEntry(date: .now, day: .sample)
  TodayEntry(date: .now, day: nil)
}

#Preview("Medium", as: .systemMedium) {
  KeelWidget()
} timeline: {
  TodayEntry(date: .now, day: .sample)
}
