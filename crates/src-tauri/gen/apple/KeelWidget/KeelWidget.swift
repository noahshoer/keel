import AppIntents
import SwiftUI
import WidgetKit

// The task list widget: one of Keel's pages, chosen in Edit Widget. It only
// draws (see Pages.swift); its circles and titles run WidgetActions.swift.

@main
struct KeelWidgets: WidgetBundle {
  var body: some Widget {
    TasksWidget()
    AddTaskWidget()
  }
}

struct TasksConfiguration: WidgetConfigurationIntent {
  static let title: LocalizedStringResource = "Tasks"
  static let description = IntentDescription("The page to show.")

  @Parameter(title: "Page")
  var page: ListPage?
}

struct TasksWidget: Widget {
  var body: some WidgetConfiguration {
    // The kind of the first version, which only showed Today: one already on
    // the Home Screen stays there.
    AppIntentConfiguration(
      kind: "today", intent: TasksConfiguration.self, provider: TasksProvider()
    ) { TasksView(entry: $0) }
      .configurationDisplayName("Tasks")
      .description("Today, or any project, label or filter. Tap a circle to complete a task.")
      .supportedFamilies([
        .systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline,
      ])
      .contentMarginsDisabled()
  }
}

// MARK: - Timeline

struct TasksEntry: TimelineEntry {
  let date: Date
  let page: String
  let name: String
  /// Nil when Keel hasn't left anything for this date: it was never opened,
  /// not for a week, or the page is gone.
  let day: Day?
  var gone = false

  static let sample = TasksEntry(
    date: .now, page: "today", name: "Today",
    day: Day(
      date: "", count: 4,
      tasks: [
        Row(
          id: "1", title: "Water the plants", priority: 4, due: nil, overdue: true,
          when: "Yesterday", project: "Home"),
        Row(
          id: "2", title: "Send the invoice", priority: 1, due: nil, overdue: false,
          when: "10 AM", project: "Work"),
        Row(
          id: "3", title: "Call mom", priority: 4, due: nil, overdue: false, when: "5 PM",
          project: "Family"),
        Row(
          id: "4", title: "Read a chapter", priority: 3, due: nil, overdue: false, when: nil,
          project: "Inbox"),
      ]))
}

struct TasksProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> TasksEntry { .sample }

  func snapshot(for configuration: TasksConfiguration, in context: Context) async -> TasksEntry {
    context.isPreview ? .sample : entries(configuration)[0]
  }

  func timeline(for configuration: TasksConfiguration, in context: Context) async -> Timeline<
    TasksEntry
  > {
    // Keel asks for a new timeline when tasks change; until then each day's
    // entry takes over at its midnight.
    Timeline(entries: entries(configuration), policy: .never)
  }

  /// Now, then one entry per later day, then one past the last day.
  private func entries(_ configuration: TasksConfiguration) -> [TasksEntry] {
    let pages = Pages.load()
    let id = configuration.page?.id ?? "today"
    let name = configuration.page?.name ?? "Today"
    guard let page = pages.first(where: { $0.id == id }) else {
      return [TasksEntry(date: .now, page: id, name: name, day: nil, gone: !pages.isEmpty)]
    }
    func entry(_ date: Date, _ day: Day?) -> TasksEntry {
      TasksEntry(date: date, page: id, name: page.name, day: day)
    }
    let calendar = Calendar(identifier: .gregorian)
    let today = calendar.startOfDay(for: .now)
    let days = page.days.compactMap { day in day.start.map { ($0, day) } }
    var entries = [entry(.now, days.first { $0.0 == today }?.1)]
    for (start, day) in days where start > today {
      entries.append(entry(start, day))
    }
    if let last = days.last?.0, last >= today,
      let end = calendar.date(byAdding: .day, value: 1, to: last)
    {
      entries.append(entry(end, nil))
    }
    return entries
  }
}

// MARK: - Look

struct TasksView: View {
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetContentMargins) private var margins
  let entry: TasksEntry

  var body: some View {
    content.containerBackground(Palette.page, for: .widget)
  }

  private var open: OpenPageIntent { OpenPageIntent(page: entry.page, add: false) }

  @ViewBuilder private var content: some View {
    switch family {
    case .accessoryInline: Text(line)
    case .accessoryCircular:
      // The background isn't in the button: there it takes the tap, and Keel
      // opens as it was.
      Button(intent: open) { CircularView(entry: entry) }
        .buttonStyle(.plain)
        .background { AccessoryWidgetBackground() }
    case .accessoryRectangular:
      Button(intent: open) { RectangularView(day: entry.day, line: line) }.buttonStyle(.plain)
    default:
      ListView(entry: entry, open: open, wide: family != .systemSmall)
        .padding(margins)
        .background {
          // Between and below the rows a tap opens the page too.
          Button(intent: open) { Color.clear.contentShape(Rectangle()) }
            .buttonStyle(.plain)
            .accessibilityHidden(true)
        }
    }
  }

  private var line: String {
    guard let day = entry.day else { return "Open Keel" }
    guard entry.page == "today" else { return "\(entry.name): \(day.count)" }
    switch day.count {
    case 0: return "Nothing due today"
    case 1: return "1 task today"
    default: return "\(day.count) tasks today"
    }
  }
}

/// The Home Screen sizes: a heading with the count, then as many tasks as fit.
struct ListView: View {
  let entry: TasksEntry
  let open: OpenPageIntent
  let wide: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      Button(intent: open) {
        HStack(alignment: .firstTextBaseline) {
          Text(entry.name).foregroundStyle(Palette.accent).lineLimit(1).privacySensitive()
          Spacer(minLength: 4)
          if let day = entry.day, day.count > 0 {
            Text("\(day.count)").foregroundStyle(Palette.muted)
          }
        }
        .font(.headline)
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .widgetAccentable()
      if let day = entry.day {
        if day.tasks.isEmpty {
          message(["today", "upcoming"].contains(entry.page) ? "Nothing due" : "No tasks")
        } else {
          // The first of these that fits: large text shows fewer tasks, and
          // a task goes before the line that counts the rest. That line
          // only fits under four tasks when the rows are lower.
          ViewThatFits(in: .vertical) {
            ForEach([4, 3, 2, 1], id: \.self) { limit in
              rows(day, limit: limit, counted: true, height: 25)
              rows(day, limit: limit, counted: true, height: 20)
              rows(day, limit: limit, counted: false, height: 20)
            }
          }
        }
      } else {
        message(
          entry.gone
            ? "This page is gone. Hold the widget to choose another."
            : "Open Keel to see your tasks")
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private func rows(_ day: Day, limit: Int, counted: Bool, height: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(day.tasks.prefix(limit)) {
        TaskLine(task: $0, open: open, wide: wide, height: height)
      }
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
  let open: OpenPageIntent
  let wide: Bool
  let height: CGFloat

  var body: some View {
    HStack(spacing: 0) {
      // A button, not a toggle: on iOS 27.0 a toggle in a widget fades and
      // the widget isn't redrawn until its page is left.
      Button(intent: CompleteTaskIntent(id: task.id, due: task.due)) {
        TaskCircle(color: Palette.priority(task.priority))
      }
      .buttonStyle(.plain)
      .accessibilityLabel("Complete \(task.title)")
      Button(intent: open) {
        HStack(spacing: 4) {
          Text(task.title).font(.subheadline).lineLimit(1).privacySensitive()
          Spacer(minLength: 0)
          if wide, let note = task.when ?? task.project {
            Text(note)
              .font(.caption)
              .foregroundStyle(task.overdue ? Palette.p1 : Palette.muted)
              .lineLimit(1)
              .layoutPriority(1)
          }
        }
        .frame(minHeight: height)
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
    }
    // As high as the title: the circle would take all the height there is,
    // and a few tasks would spread over the widget.
    .fixedSize(horizontal: false, vertical: true)
  }
}

/// Keel's round checkbox, in the priority's color. What takes the tap reaches
/// past the circle.
struct TaskCircle: View {
  let color: Color

  var body: some View {
    ZStack {
      Circle().fill(color.opacity(0.12))
      Circle().strokeBorder(color, lineWidth: 1.5)
    }
    .frame(width: 15, height: 15)
    // Not `invalidatableContent()`: on iOS 27.0 a tap on such a drawing goes
    // through its button to the one behind the list.
    .frame(width: 22, alignment: .leading)
    .frame(maxHeight: .infinity)
    .contentShape(Rectangle())
  }
}

/// Lock Screen, round: the count.
struct CircularView: View {
  let entry: TasksEntry

  var body: some View {
    Group {
      if let day = entry.day {
        VStack(spacing: -2) {
          Text("\(day.count)").font(.title2.bold()).minimumScaleFactor(0.6)
          Text(entry.page == "today" ? "today" : entry.name)
            .font(.caption2)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .padding(.horizontal, 6)
        }
      } else {
        Image(systemName: "checklist")
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .contentShape(Circle())
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(entry.day.map { "\(entry.name): \($0.count) tasks" } ?? "Open Keel")
  }
}

/// Lock Screen, wide: the count and the first two tasks.
struct RectangularView: View {
  let day: Day?
  let line: String

  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(line).font(.headline).lineLimit(1).widgetAccentable()
      ForEach((day?.tasks ?? []).prefix(2)) {
        Text($0.title).font(.subheadline).lineLimit(1).privacySensitive()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
