import Foundation
import WidgetKit

/// Hands the Today widget what it shows, through a file in the folder the app
/// and the widget share (the App Group). `KeelWidget.swift` in `gen/apple`
/// reads it; the group and file names there must match these.
enum Widget {
  private static let group = "group.com.nshoe.keel"
  private static let file = "today.json"

  /// Saves the days and redraws the widget, unless nothing changed.
  static func save(_ json: String) throws {
    guard
      let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
    else {
      Diag.log("widget: no shared folder (is the app signed with \(group)?)")
      return
    }
    let url = folder.appendingPathComponent(file)
    let data = Data(json.utf8)
    if (try? Data(contentsOf: url)) == data { return }
    try data.write(to: url, options: .atomic)
    WidgetCenter.shared.reloadAllTimelines()
  }
}
