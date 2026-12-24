import UIKit
import WebKit

/// While the task view or the add card is open, the page under it stays put. A field
/// focused in the task sheet sits where the keyboard will be, so WebKit
/// scrolls the whole page (the web view's scroll view) to reveal it, and the
/// list under the sheet moves. The sheet lifts itself above the keyboard
/// (`window.keelKeyboard`), so while the page holds the scroll, any move of
/// it is put back inside the same change, before it's drawn. WebKit keeps
/// its keyboard handling otherwise (the visual viewport still resizes), and
/// with nothing open over the page nothing is held.
///
/// The hold is asked for from the page, so it can arrive after WebKit has
/// already scrolled for a keyboard that came up at once (0 s). It holds the
/// page where it rests, never where it finds it: held shifted, the page
/// stayed the keyboard's height up after the keyboard had gone.
enum PageScroll {
  private static weak var webview: WKWebView?
  private static var observation: NSKeyValueObservation?
  /// Where the page rests: the app is exactly the screen's height and its
  /// lists scroll inside it, so only WebKit's keyboard reveal moves the page.
  private static let rest = CGPoint.zero

  static func attach(_ webview: WKWebView) {
    self.webview = webview
  }

  static func hold(_ on: Bool) {
    guard let sv = webview?.scrollView else { return }
    if on {
      let found = sv.contentOffset
      observation = observation ?? sv.observe(\.contentOffset, options: [.new]) { sv, _ in
        // Setting it from here notifies again, with the held value: no loop.
        guard sv.contentOffset != rest else { return }
        sv.setContentOffset(rest, animated: false)
      }
      if found != rest {
        sv.setContentOffset(rest, animated: false)
        Diag.log(String(format: "page scroll was at %.1f,%.1f, put back", found.x, found.y))
      }
    } else {
      observation?.invalidate()
      observation = nil
    }
    Diag.log("page scroll \(on ? "held" : "free")")
  }
}
