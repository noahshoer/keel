import AppIntents
import SwiftUI
import WidgetKit

// The Add Task widget. iOS has no typing in widgets, so it opens Keel on the
// chosen page with the add card and the keyboard up.

struct AddTaskConfiguration: WidgetConfigurationIntent {
  static let title: LocalizedStringResource = "Add Task"
  static let description = IntentDescription("Where the new task goes.")

  @Parameter(title: "Add to")
  var page: AddPage?
}

struct AddEntry: TimelineEntry {
  let date: Date
  /// Nil until Keel has been opened once.
  let page: AddPage?
}

struct AddProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> AddEntry {
    AddEntry(date: .now, page: nil)
  }

  func snapshot(for configuration: AddTaskConfiguration, in context: Context) async -> AddEntry {
    let pages = Pages.load()
    // By id again, so a renamed page shows its new name.
    let page = pages.first { $0.id == configuration.page?.id } ?? pages.first { $0.inbox }
    return AddEntry(date: .now, page: page.map(AddPage.init))
  }

  func timeline(for configuration: AddTaskConfiguration, in context: Context) async -> Timeline<
    AddEntry
  > {
    Timeline(entries: [await snapshot(for: configuration, in: context)], policy: .never)
  }
}

struct AddTaskView: View {
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetContentMargins) private var margins
  let entry: AddEntry

  var body: some View {
    // Before Keel has run there's no Inbox id to ask for: Today is always there.
    Button(intent: OpenPageIntent(page: entry.page?.id ?? "today", add: true)) {
      if family == .accessoryCircular {
        ZStack {
          AccessoryWidgetBackground()
          Image(systemName: "plus").font(.title2.bold())
        }
      } else {
        VStack(alignment: .leading, spacing: 2) {
          Image(systemName: "plus")
            .font(.title2.bold())
            .foregroundStyle(.white)
            .frame(width: 48, height: 48)
            .background(Palette.button, in: Circle())
            .widgetAccentable()
          Spacer(minLength: 4)
          Text("Add task").font(.headline).foregroundStyle(.primary)
          Text(entry.page?.name ?? "Keel")
            .font(.subheadline)
            .foregroundStyle(Palette.muted)
            .lineLimit(1)
            .privacySensitive()
        }
        .padding(margins)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .contentShape(Rectangle())
      }
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Add task to \(entry.page?.name ?? "Keel")")
    .containerBackground(Palette.page, for: .widget)
  }
}

struct AddTaskWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(
      kind: "add", intent: AddTaskConfiguration.self, provider: AddProvider()
    ) { AddTaskView(entry: $0) }
      .configurationDisplayName("Add Task")
      .description("Opens Keel ready to type a new task.")
      .supportedFamilies([.systemSmall, .accessoryCircular])
      .contentMarginsDisabled()
  }
}
