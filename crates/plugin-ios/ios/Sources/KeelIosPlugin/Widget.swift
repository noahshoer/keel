import Foundation
import WidgetKit

/// Hands the widgets what they show, through a file in the folder the app and
/// the widgets share (the App Group). `Pages.swift` in `gen/apple/Shared`
/// reads it; the group and file names there must match these.
enum Widget {
  private static let group = "group.com.nshoe.keel"
  private static let file = "pages.json"

  /// Saves the pages and redraws the widgets and controls, unless nothing changed.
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
    ControlCenter.shared.reloadAllControls()
  }
}
