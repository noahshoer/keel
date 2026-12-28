import AppIntents
import SwiftUI
import WidgetKit

// Keel's controls, for Control Center, the Lock Screen and the Action button.
// iOS draws a shortcut used as a control with the app's icon, blurred; a
// control brings a symbol of its own, which stays sharp. (iOS takes only
// symbols here, not pictures.) They read what the widgets read (Pages.swift).

/// "Add Task": Keel with the add card up, in the Inbox or the place chosen.
struct AddTaskControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    AppIntentControlConfiguration(kind: "add-task", provider: AddTaskControlProvider()) { place in
      ControlWidgetButton(action: OpenPageIntent(page: place.id, add: true)) {
        Label(place.title, systemImage: "plus").privacySensitive(place.chosen)
      }
    }
    .displayName("Add Task")
    .description("Opens Keel ready to type a new task.")
  }
}

struct AddTaskControlSetup: ControlConfigurationIntent {
  static let title: LocalizedStringResource = "Add Task"

  @Parameter(title: "Add to")
  var page: AddPage?
}

struct AddTaskControlProvider: AppIntentControlValueProvider {
  struct Place {
    let id: String
    let title: String
    let chosen: Bool
  }

  func previewValue(configuration: AddTaskControlSetup) -> Place { place(configuration) }
  func currentValue(configuration: AddTaskControlSetup) async throws -> Place {
    place(configuration)
  }

  /// By id again, so a renamed page shows its new name.
  private func place(_ setup: AddTaskControlSetup) -> Place {
    let pages = Pages.load().pages
    if let page = pages.first(where: { $0.id == setup.page?.id }), !page.inbox {
      return Place(id: page.id, title: "Add to \(page.name)", chosen: true)
    }
    // Before Keel has run there's no Inbox id to ask for: Today is always there.
    return Place(id: pages.first { $0.inbox }?.id ?? "today", title: "Add Task", chosen: false)
  }
}

/// "Open Page": Keel on the page chosen, Today at first.
struct OpenPageControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    AppIntentControlConfiguration(kind: "open-page", provider: OpenPageControlProvider()) { page in
      ControlWidgetButton(action: OpenPageIntent(page: page.id, add: false)) {
        Label(page.name, systemImage: page.symbol).privacySensitive()
      }
    }
    .displayName("Open Page")
    .description("Opens Keel on Today, or any project, label or filter.")
  }
}

struct OpenPageControlSetup: ControlConfigurationIntent {
  static let title: LocalizedStringResource = "Open Page"

  @Parameter(title: "Page")
  var page: ListPage?
}

struct OpenPageControlProvider: AppIntentControlValueProvider {
  struct Shown {
    var id = "today"
    var name = "Today"
    var symbol = Page.Group.main.symbol
  }

  func previewValue(configuration: OpenPageControlSetup) -> Shown { shown(configuration) }
  func currentValue(configuration: OpenPageControlSetup) async throws -> Shown {
    shown(configuration)
  }

  private func shown(_ setup: OpenPageControlSetup) -> Shown {
    guard let page = Pages.load().pages.first(where: { $0.id == setup.page?.id }) else {
      return Shown()
    }
    return Shown(id: page.id, name: page.name, symbol: page.group.symbol)
  }
}

/// "Complete Task": one chosen task, best a repeating one. Its circle is filled
/// until the task is due again.
struct CompleteTaskControl: ControlWidget {
  static let kind = "complete-task"

  var body: some ControlWidgetConfiguration {
    AppIntentControlConfiguration(kind: Self.kind, provider: CompleteTaskControlProvider()) {
      task in
      ControlWidgetButton(action: FinishTaskIntent(id: task?.id ?? "")) {
        Label(
          task?.title ?? "Choose a task",
          systemImage: task?.done == true ? "checkmark.circle.fill" : "circle")
      }
      .disabled(task == nil)
      .privacySensitive()
    }
    .displayName("Complete Task")
    .description("Completes a task you choose. Best for one that repeats.")
    .promptsForUserConfiguration()
  }
}

struct CompleteTaskControlSetup: ControlConfigurationIntent {
  static let title: LocalizedStringResource = "Complete Task"

  @Parameter(title: "Task")
  var task: TaskChoice?
}

struct CompleteTaskControlProvider: AppIntentControlValueProvider {
  func previewValue(configuration: CompleteTaskControlSetup) -> ControlTask? {
    task(configuration)
  }
  func currentValue(configuration: CompleteTaskControlSetup) async throws -> ControlTask? {
    task(configuration)
  }

  /// Nil once a task that doesn't repeat is completed, or a task is deleted.
  private func task(_ setup: CompleteTaskControlSetup) -> ControlTask? {
    Pages.load().tasks.first { $0.id == setup.task?.id }
  }
}

/// A task the control can complete. The shortcuts' `TaskEntity` asks Rust, which
/// isn't here.
struct TaskChoice: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Task"
  static let defaultQuery = TaskChoiceQuery()

  let id: String
  let title: String
  let project: String

  init(_ task: ControlTask) {
    id = task.id
    title = task.title
    project = task.project ?? ""
  }

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(title)", subtitle: "\(project)")
  }
}

struct TaskChoiceQuery: EntityStringQuery {
  func entities(for ids: [String]) async throws -> [TaskChoice] {
    Pages.load().tasks.filter { ids.contains($0.id) }.map(TaskChoice.init)
  }

  func entities(matching text: String) async throws -> [TaskChoice] {
    Pages.load().tasks.filter { $0.title.localizedCaseInsensitiveContains(text) }
      .map(TaskChoice.init)
  }

  func suggestedEntities() async throws -> [TaskChoice] {
    Pages.load().tasks.map(TaskChoice.init)
  }
}
