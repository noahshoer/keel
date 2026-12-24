import ObjectiveC
import UIKit

/// The edit menu's Format in a description (web/src/markdown/RichText.tsx) has
/// Bold and Italic, which Keel stores as Markdown. Markdown has no underline or
/// strikethrough here, so those aren't offered.
///
/// WebKit's method isn't public: if it's missing, nothing changes and the log
/// says so. (The page ignores them either way.)
enum FormatMenu {
  static let selector = NSSelectorFromString("canPerformActionForWebView:withSender:")
  static let hidden: Set<String> = ["toggleUnderline:", "_toggleStrikeThrough:"]

  /// On Keel's subclass of the content view (`KeyboardBar`), so WebKit's own
  /// class is left alone.
  static func trim(_ cls: AnyClass, over base: AnyClass) {
    guard let method = class_getInstanceMethod(base, selector) else {
      Diag.log("format menu: no \(NSStringFromSelector(selector)), unchanged")
      return
    }
    typealias CanPerform = @convention(c) (AnyObject, Selector, Selector, AnyObject?) -> Bool
    let own = unsafeBitCast(method_getImplementation(method), to: CanPerform.self)
    let trimmed: @convention(block) (AnyObject, Selector, AnyObject?) -> Bool = { view, action, sender in
      if hidden.contains(NSStringFromSelector(action)) { return false }
      return own(view, selector, action, sender)
    }
    class_addMethod(cls, selector, imp_implementationWithBlock(trimmed), method_getTypeEncoding(method))
  }
}
