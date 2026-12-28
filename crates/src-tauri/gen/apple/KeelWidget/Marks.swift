import SwiftUI

/// The mark a completed circle fills with, as in the app: `DoneMark` in
/// web/src/shell/icons.tsx, the same drawings in the same boxes.
struct DoneMark: View {
  /// A `CompletionIcon` (web/src/lists/completion.ts); anything else is the wave.
  let name: String

  var body: some View {
    switch name {
    case "pine":
      Drawing(box: CGRect(x: 20, y: 12, width: 24, height: 22), path: Self.tree)
    case "reflection":
      let box = CGRect(x: 16, y: 10, width: 32, height: 44)
      ZStack {
        Drawing(box: box, path: Self.shore)
        Drawing(box: box, path: Self.mirrored).opacity(0.45)
      }
    default:
      Drawing(box: CGRect(x: 0, y: 0, width: 24, height: 24), path: Self.wave)
    }
  }

  /// A path in an SVG `viewBox`, centered in the space there is.
  private struct Drawing: Shape {
    let box: CGRect
    let path: Path

    func path(in rect: CGRect) -> Path {
      let scale = min(rect.width / box.width, rect.height / box.height)
      return path.applying(
        CGAffineTransform(translationX: rect.midX, y: rect.midY)
          .scaledBy(x: scale, y: scale)
          .translatedBy(x: -box.midX, y: -box.midY))
    }
  }

  private static let wave = {
    var line = Path()
    line.move(to: CGPoint(x: 3.5, y: 13))
    line.addQuadCurve(to: CGPoint(x: 10.5, y: 13), control: CGPoint(x: 7, y: 10))
    line.addQuadCurve(to: CGPoint(x: 17.5, y: 13), control: CGPoint(x: 14, y: 16))
    line.addQuadCurve(to: CGPoint(x: 22, y: 12), control: CGPoint(x: 21, y: 10))
    return line.strokedPath(StrokeStyle(lineWidth: 2.6, lineCap: .round))
  }()

  private static let tree = {
    let trunk = CGRect(x: 31, y: 30, width: 2, height: 3)
    return outlined(1.4).union(
      Path(roundedRect: trunk, cornerSize: CGSize(width: 0.5, height: 0.5)))
  }()

  /// The smaller tree of the reflection: translate(32 15.3) scale(.82) translate(-32 -15).
  private static let small = CGAffineTransform(translationX: 32, y: 15.3)
    .scaledBy(x: 0.82, y: 0.82)
    .translatedBy(x: -32, y: -15)

  private static let shore = {
    var water = Path()
    water.move(to: CGPoint(x: 17, y: 32))
    water.addQuadCurve(to: CGPoint(x: 27, y: 32), control: CGPoint(x: 22, y: 30.6))
    water.addQuadCurve(to: CGPoint(x: 37, y: 32), control: CGPoint(x: 32, y: 33.4))
    water.addQuadCurve(to: CGPoint(x: 47, y: 32), control: CGPoint(x: 42, y: 30.6))
    return outlined(1.8).applying(small)
      .union(water.strokedPath(StrokeStyle(lineWidth: 3, lineCap: .round)))
  }()

  private static let mirrored = pine.applying(small)
    .applying(CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: 64))

  /// A union, since a fill and a stroke in one path cancel out where they overlap.
  private static func outlined(_ width: CGFloat) -> Path {
    pine.union(pine.strokedPath(StrokeStyle(lineWidth: width, lineJoin: .round)))
  }

  /// `PINE` in icons.tsx.
  private static let pine = {
    var path = Path()
    func line(_ x: CGFloat, _ y: CGFloat) { path.addLine(to: CGPoint(x: x, y: y)) }
    func curve(_ cx: CGFloat, _ cy: CGFloat, _ x: CGFloat, _ y: CGFloat) {
      path.addQuadCurve(to: CGPoint(x: x, y: y), control: CGPoint(x: cx, y: cy))
    }
    path.move(to: CGPoint(x: 32, y: 15))
    line(36, 20.6)
    curve(35.2, 21, 34.3, 20.9)
    line(39, 26.2)
    curve(37.8, 26.7, 36.4, 26.5)
    line(41.4, 31.2)
    curve(32, 29.6, 22.6, 31.2)
    line(27.6, 26.5)
    curve(26.2, 26.7, 25, 26.2)
    line(29.7, 20.9)
    curve(28.8, 21, 28, 20.6)
    path.closeSubpath()
    return path
  }()
}
