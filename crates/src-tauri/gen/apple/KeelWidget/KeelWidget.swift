import AppIntents
import SwiftUI
import WidgetKit
import os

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
  /// The mark a completed circle shows.
  var mark = "wave"
  /// The rows just completed, by `Row.key`, and whether each has left. One that
  /// has is still in the list, at no height: a widget only animates what's there
  /// before and after.
  var done: [String: Bool] = [:]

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
    context.isPreview ? .sample : entries(configuration, context).last { $0.date <= .now } ?? .sample
  }

  func timeline(for configuration: TasksConfiguration, in context: Context) async -> Timeline<
    TasksEntry
  > {
    // Keel asks for a new timeline when tasks change; until then each day's
    // entry takes over at its midnight.
    Timeline(entries: entries(configuration, context), policy: .never)
  }

  /// Now, then one entry per later day, then one past the last day. Just after
  /// tasks were completed here, their rows are still there, to leave.
  private func entries(_ configuration: TasksConfiguration, _ context: Context) -> [TasksEntry] {
    let file = Pages.load()
    let id = configuration.page?.id ?? "today"
    let name = configuration.page?.name ?? "Today"
    guard let page = file.pages.first(where: { $0.id == id }) else {
      return [TasksEntry(date: .now, page: id, name: name, day: nil, gone: !file.pages.isEmpty)]
    }
    func entry(_ date: Date, _ day: Day?, done: [String: Bool] = [:]) -> TasksEntry {
      TasksEntry(date: date, page: id, name: page.name, day: day, mark: file.mark, done: done)
    }
    let calendar = Calendar(identifier: .gregorian)
    let now = Date.now
    let today = calendar.startOfDay(for: now)
    let days = page.days.compactMap { day in day.start.map { ($0, day) } }
    let current = days.first { $0.0 == today }?.1
    var entries = [entry(now, current)]
    if let current, let completed = Completed.load() {
      let before = Pages(completed.before).pages.first { $0.id == id }?
        .days.first { $0.start == today }
      let listed = Set(current.tasks.map(\.key))
      var day = current
      var left: [String: Date] = [:]
      for (index, task) in (before?.tasks ?? []).enumerated() where !listed.contains(task.key) {
        guard let time = completed.tasks[task.key] else { continue }
        day.tasks.insert(task, at: min(index, day.tasks.count))
        left[task.key] = Self.start("\(context.family) \(id) \(task.key)", completed: time)
      }
      if let last = left.values.max() {
        entries = ([now] + left.values.filter { $0 > now }.sorted()).map { date in
          day.count = current.count + left.values.count { $0 > date }
          return entry(date, day, done: left.mapValues { $0 <= date })
        }
        entries.append(entry(last.addingTimeInterval(Completed.window), current))
      }
    }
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

  /// When a completed row leaves: a moment after iOS first redraws this
  /// widget, which has to show the row in place before it can animate it. iOS
  /// then waits for the next whole second. Remembered, so a widget redrawn
  /// again doesn't show the row leaving twice.
  private static func start(_ row: String, completed: Date) -> Date {
    starts.withLock { starts in
      starts = starts.filter { -$0.value.timeIntervalSinceNow < Completed.window }
      if let start = starts[row] { return start }
      // Redrawn this late, it was most likely redrawn before.
      let start = -completed.timeIntervalSinceNow > 3 ? completed : .now.addingTimeInterval(0.5)
      starts[row] = start
      return start
    }
  }

  private static let starts = OSAllocatedUnfairLock(initialState: [String: Date]())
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
      ListView(entry: entry, open: open, wide: family != .systemSmall, margins: margins)
        .background {
          // Around and below the rows a tap opens the page too.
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
  let margins: EdgeInsets

  /// The lowest a row gets; larger text makes it higher, and fewer fit.
  @ScaledMetric(relativeTo: .subheadline) private var least = 28.0

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Button(intent: open) {
        HStack(alignment: .firstTextBaseline) {
          Text(entry.name).foregroundStyle(Palette.accent).lineLimit(1).privacySensitive()
          Spacer(minLength: 4)
          if let day = entry.day, day.count > 0 {
            Text("\(day.count)").foregroundStyle(Palette.muted)
          }
        }
        .font(.headline)
        .padding(.leading, margins.leading)
        .padding(.trailing, margins.trailing)
        .padding(.top, margins.top - 2)
        .padding(.bottom, 1)
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .widgetAccentable()
      if let day = entry.day {
        if day.tasks.isEmpty {
          message(["today", "upcoming"].contains(entry.page) ? "Nothing due" : "No tasks")
        } else {
          GeometryReader { space in
            // Not ViewThatFits: it draws every choice, and a circle's tap and
            // a row's exit need the row to stay the same view.
            let room = space.size.height - margins.bottom / 2
            let fit = min(4, max(1, Int(room / max(28, least))))
            rows(day, limit: fit, height: min(31, room / CGFloat(fit)))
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

  private func rows(_ day: Day, limit: Int, height: CGFloat) -> some View {
    // Rows that are leaving don't count, so the ones that take their place are
    // already there, below the edge.
    var staying = 0
    let shown = day.tasks.prefix { task in
      if entry.done[task.key] == nil { staying += 1 }
      return staying <= limit
    }
    return VStack(alignment: .leading, spacing: 0) {
      ForEach(shown, id: \.key) { task in
        TaskLine(
          task: task, done: entry.done[task.key] != nil, mark: entry.mark, open: open,
          wide: wide, height: height, margins: margins
        )
        .modifier(SwitchOff(off: entry.done[task.key] == true, height: height))
        .transition(
          .asymmetric(
            insertion: entry.done.isEmpty ? .opacity : .move(edge: .bottom),
            removal: entry.done.isEmpty ? .identity : .opacity))
      }
    }
    .animation(SwitchOff.rise, value: shown.map(\.key))
    .frame(height: height * CGFloat(limit), alignment: .top)
    .clipped()
  }

  private func message(_ text: String) -> some View {
    Text(text)
      .font(.subheadline)
      .foregroundStyle(Palette.muted)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .multilineTextAlignment(.center)
      .padding(.horizontal, margins.leading)
  }
}

/// A task: the circle, which completes it, and the rest, which opens the page.
struct TaskLine: View {
  let task: Row
  let done: Bool
  let mark: String
  let open: OpenPageIntent
  let wide: Bool
  let height: CGFloat
  let margins: EdgeInsets

  /// From the widget's edge to the title: what takes the circle's tap.
  private var reach: CGFloat { max(44, margins.leading + TaskToggle.circle + 6) }

  var body: some View {
    // The toggle draws the whole row, because iOS changes only what a toggle
    // draws at the tap, before Keel has saved anything: the circle fills and
    // the title turns muted together.
    Toggle(isOn: done, intent: CompleteTaskIntent(id: task.id, due: task.due)) {
      Text("Complete \(task.title)")
    }
    .toggleStyle(
      TaskToggle(task: task, mark: mark, wide: wide, height: height, margins: margins, reach: reach)
    )
    .overlay(alignment: .trailing) {
      Button(intent: open) {
        Color.clear.contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityLabel(task.title)
      .padding(.leading, reach)
    }
    .frame(height: height)
  }
}

/// Keel's round checkbox and the title beside it. On, the circle fills with the
/// priority's color and the mark pops in, as in the app (`.task.completing` in
/// web/src/styles/app.css).
struct TaskToggle: ToggleStyle {
  static let circle: CGFloat = 22

  @Environment(\.widgetRenderingMode) private var mode
  let task: Row
  let mark: String
  let wide: Bool
  let height: CGFloat
  let margins: EdgeInsets
  let reach: CGFloat

  func makeBody(configuration: Configuration) -> some View {
    let on = configuration.isOn
    HStack(spacing: 0) {
      ZStack {
        Circle().fill(ring.opacity(0.12))
        Circle().strokeBorder(ring, lineWidth: 1.75)
        // A tinted or clear Home Screen draws every color as white, where a
        // white mark needs a fainter circle to show.
        Circle().fill(fill.opacity(mode == .fullColor ? 1 : 0.35))
          .scaleEffect(on ? 1 : 0.8)
          .opacity(on ? 1 : 0)
        DoneMark(name: mark)
          .foregroundStyle(.white)
          .frame(width: 16, height: 16)
          .scaleEffect(on ? 1 : 0.4)
          .opacity(on ? 1 : 0)
      }
      .frame(width: Self.circle, height: Self.circle)
      .padding(.leading, margins.leading)
      .frame(width: reach, height: height, alignment: .leading)
      HStack(spacing: 4) {
        Text(task.title).font(.subheadline).lineLimit(1).privacySensitive()
          .foregroundStyle(on ? AnyShapeStyle(Palette.muted) : AnyShapeStyle(.primary))
        Spacer(minLength: 0)
        if wide, let note = task.when ?? task.project {
          Text(note)
            .font(.caption)
            .foregroundStyle(task.overdue ? Palette.p1 : Palette.muted)
            .lineLimit(1)
            .layoutPriority(1)
        }
      }
      .padding(.trailing, margins.trailing)
    }
    .frame(height: height)
    .contentShape(Rectangle())
    .animation(.spring(duration: 0.3, bounce: 0.4), value: on)
  }

  private var ring: Color { Palette.priority(task.priority) }
  private var fill: Color { task.priority == 4 ? Palette.button : ring }
}

/// How a completed row leaves, as in the app (`tv-off` and `row-collapse` in
/// app.css): like an old TV it squashes to a line, then shrinks to a dot, while
/// the rows below rise. Not a `Transition`: a widget plays only SwiftUI's own,
/// and fades instead of any other. The second step narrows a mask, because two
/// scales on one view play as one. Nothing goes down to zero, or iOS drops the
/// row and fades the whole list; and an animated opacity on the row itself would
/// blur every title.
struct SwitchOff: ViewModifier {
  static let rise = Animation.timingCurve(0.4, 0, 0.2, 1, duration: 0.32)

  @Environment(\.accessibilityReduceMotion) private var still
  let off: Bool
  let height: CGFloat

  func body(content: Content) -> some View {
    content
      .scaleEffect(x: 1, y: off && !still ? 0.03 : 1)
      .animation(.easeIn(duration: 0.17), value: off)
      .mask {
        Rectangle()
          .scaleEffect(x: off && !still ? 0.001 : 1)
          .opacity(off && still ? 0.01 : 1)
          .animation(.easeOut(duration: still ? 0.3 : 0.2).delay(still ? 0 : 0.17), value: off)
      }
      .frame(height: off ? 0 : height)
      .animation(
        still ? .linear(duration: 0.01).delay(0.3) : Self.rise.delay(0.14), value: off)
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
