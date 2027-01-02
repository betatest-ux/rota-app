import CoreGraphics
import CoreText
import Foundation

// Tries the iPhone's text reader on sample rotas, on a Mac. See scripts/reading/score.sh.
// small <picture> <out>: writes the small copy. read <picture> <boxes.json> <out.json>: reads it.

struct Input: Decodable { let quad: [Double]; let light: Bool }

func anchored(_ cut: Page, _ anchor: Page) -> Page {
  let width = anchor.width + cut.width
  var grey = [UInt8](repeating: 255, count: width * cut.height)
  for y in 0..<cut.height {
    for x in 0..<anchor.width where y < anchor.height { grey[y * width + x] = anchor.grey[y * anchor.width + x] }
    for x in 0..<cut.width { grey[y * width + anchor.width + x] = cut.grey[y * cut.width + x] }
  }
  return Page(width: width, height: cut.height, grey: grey)
}
func written(_ text: String, tall: Int, height: Int) -> Page {
  let font = CTFontCreateWithName("Helvetica" as CFString, CGFloat(tall), nil)
  let line = CTLineCreateWithAttributedString(
    NSAttributedString(string: text, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): font]))
  let width = Int(CTLineGetTypographicBounds(line, nil, nil, nil)) + 20
  var grey = [UInt8](repeating: 255, count: width * height)
  grey.withUnsafeMutableBytes { bytes in
    let context = CGContext(
      data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width,
      space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
    context.textPosition = CGPoint(x: 10, y: CGFloat(height) / 2 - CGFloat(tall) * 0.36)
    CTLineDraw(line, context)
  }
  return Page(width: width, height: height, grey: grey)
}
func joined(_ words: [Page.Word]) -> String {
  words.sorted { $0.box.minX < $1.box.minX }.map(\.text).joined(separator: " ")
}
/// Many cut-out lines on one page, one below another, so that Vision runs fewer times.
func sheet(_ cuts: [Page]) -> (Page, [Range<Int>]) {
  let width = cuts.map(\.width).max() ?? 1
  var grey: [UInt8] = []
  var places: [Range<Int>] = []
  for cut in cuts {
    places.append(grey.count / width..<grey.count / width + cut.height)
    for y in 0..<cut.height {
      grey += cut.grey[y * cut.width..<(y + 1) * cut.width]
      grey += [UInt8](repeating: 255, count: width - cut.width)
    }
  }
  return (Page(width: width, height: grey.count / width, grey: grey), places)
}
func sheets(_ page: Page, _ lines: [Page.Line], tall: Int, room: Int, each: Int, anchor: Page?) -> [String] {
  let cuts = lines.map { line -> Page in
    let cut = page.cut(line, tall: tall, room: room) ?? Page(width: 8, height: tall + room * 2, grey: [UInt8](repeating: 255, count: 8 * (tall + room * 2)))
    return anchor.map { anchored(cut, $0) } ?? cut
  }
  return stride(from: 0, to: cuts.count, by: each).flatMap { start -> [String] in
    let (whole, places) = sheet(Array(cuts[start..<min(cuts.count, start + each)]))
    let words = whole.words()
    return places.map { place in joined(words.filter { place.contains(Int($0.box.midY)) }) }
  }
}

let label = written("Shift:", tall: 40, height: 72)
let ways: [(String, (Page, [Page.Line]) -> [String])] = [
  ("alone", { page, lines in lines.map { $0.cutWords(page, tall: 40, room: 20) } }),
  ("labelled", { page, lines in lines.map { line in page.cut(line, tall: 40, room: 16).map { joined(anchored($0, label).words()) } ?? "" } }),
  ("sheet", { page, lines in sheets(page, lines, tall: 40, room: 16, each: 24, anchor: nil) }),
  ("labelled sheet", { page, lines in sheets(page, lines, tall: 40, room: 16, each: 24, anchor: label) }),
]
extension Page.Line {
  func cutWords(_ page: Page, tall: Int, room: Int) -> String { page.cut(self, tall: tall, room: room).map { joined($0.words()) } ?? "" }
}

// Last, because the values above are only there once the lines that set them have run.
let arguments = CommandLine.arguments
guard let (page, _) = Page.open(URL(fileURLWithPath: arguments[2]), page: 0) else { fatalError("Cannot open") }

if arguments[1] == "small" {
  let small = page.small(longest: 1800)
  try! Data(small.grey).write(to: URL(fileURLWithPath: arguments[3]))
  print(small.width, small.height, page.width)
} else {
  let lines = try! JSONDecoder().decode([Input].self, from: Data(contentsOf: URL(fileURLWithPath: arguments[3])))
    .map { Page.Line(quad: $0.quad, light: $0.light) }
  var out: [String: [String]] = [:]
  for (name, way) in ways {
    let start = Date()
    out[name] = way(page, lines)
    FileHandle.standardError.write("\(name) \(Int(Date().timeIntervalSince(start) * 1000)) ms\n".data(using: .utf8)!)
  }
  try! JSONEncoder().encode(out).write(to: URL(fileURLWithPath: arguments[4]))
}
