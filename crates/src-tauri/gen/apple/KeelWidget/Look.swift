import SwiftUI

/// Keel's colors (web/src/styles/app.css), light and dark.
enum Palette {
  static let page = color(0xF5F3F0, 0x1A1A1A)
  static let accent = color(0x1F6F55, 0x5CC7A2)
  static let muted = color(0x5A5A5A, 0xA8A8A8)
  /// Behind white.
  static let button = color(0x268366, 0x268366)
  static let p1 = color(0xB83328, 0xFF7A70)
  static let p2 = color(0xEB8909, 0xFF9A14)
  static let p3 = color(0x246FE0, 0x5297FF)

  static func priority(_ n: Int) -> Color {
    switch n {
    case 1: p1
    case 2: p2
    case 3: p3
    default: muted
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
