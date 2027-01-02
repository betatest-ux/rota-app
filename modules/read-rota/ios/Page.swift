import CoreGraphics
import CoreText
import Foundation
import ImageIO
import Vision

/// A page in shades of grey, 0 being black. Kept apart from the Expo module so that it can also be
/// tried on a Mac (scripts/reading/score.sh).
struct Page {
  let width: Int
  let height: Int
  let grey: [UInt8]

  struct Line {
    /// Top left, top right, bottom right, bottom left, as x and y in turn.
    let quad: [Double]
    /// White writing on a dark box.
    let light: Bool
  }
  struct Word {
    let text: String
    let box: CGRect
  }

  /// The longest side, in pixels. More than this only makes reading slower.
  static let most = 4000

  init(width: Int, height: Int, grey: [UInt8]) {
    self.width = width
    self.height = height
    self.grey = grey
  }

  private init?(size: CGSize, draw: (CGContext) -> Void) {
    let (width, height) = (Int(size.width), Int(size.height))
    guard width > 0, height > 0 else { return nil }
    var grey = [UInt8](repeating: 255, count: width * height)
    let drawn = grey.withUnsafeMutableBytes { bytes -> Bool in
      guard
        let context = CGContext(
          data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8,
          bytesPerRow: width, space: CGColorSpaceCreateDeviceGray(),
          bitmapInfo: CGImageAlphaInfo.none.rawValue)
      else { return false }
      context.interpolationQuality = .high
      draw(context)
      return true
    }
    guard drawn else { return nil }
    self.init(width: width, height: height, grey: grey)
  }

  /// Opens a picture the right way up, or one page of a PDF.
  static func open(_ url: URL, page number: Int) -> (page: Page, pages: Int)? {
    if let pdf = CGPDFDocument(url as CFURL) {
      guard pdf.isUnlocked, let sheet = pdf.page(at: number + 1) else { return nil }
      let box = sheet.getBoxRect(.cropBox)
      let turned = sheet.rotationAngle % 180 != 0
      let size = turned ? CGSize(width: box.height, height: box.width) : box.size
      let scale = min(3000 / max(size.width, size.height, 1), 4)
      let whole = CGSize(width: size.width * scale, height: size.height * scale)
      let page = Page(size: whole) { context in
        // getDrawingTransform never makes a page bigger, so that is done first.
        context.scaleBy(x: scale, y: scale)
        context.concatenate(
          sheet.getDrawingTransform(
            .cropBox, rect: CGRect(origin: .zero, size: size), rotate: 0, preserveAspectRatio: true))
        context.drawPDFPage(sheet)
      }
      return page.map { ($0, pdf.numberOfPages) }
    }
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(
        source, 0,
        [
          kCGImageSourceCreateThumbnailFromImageAlways: true,
          kCGImageSourceCreateThumbnailWithTransform: true,
          kCGImageSourceThumbnailMaxPixelSize: most,
        ] as CFDictionary)
    else { return nil }
    let size = CGSize(width: image.width, height: image.height)
    let page = Page(size: size) { $0.draw(image, in: CGRect(origin: .zero, size: size)) }
    return page.map { ($0, 1) }
  }

  /// A smaller copy, no longer than `longest` on either side. Each pixel is the average of those it covers.
  func small(longest: Int) -> Page {
    let scale = Double(max(width, height)) / Double(longest)
    guard scale > 1 else { return self }
    let (w, h) = (Int(Double(width) / scale), Int(Double(height) / scale))
    var out = [UInt8](repeating: 0, count: w * h)
    for y in 0..<h {
      let top = Int(Double(y) * scale)
      let bottom = min(height, max(top + 1, Int(Double(y + 1) * scale)))
      for x in 0..<w {
        let left = Int(Double(x) * scale)
        let right = min(width, max(left + 1, Int(Double(x + 1) * scale)))
        var sum = 0
        for row in top..<bottom { for column in left..<right { sum += Int(grey[row * width + column]) } }
        out[y * w + x] = UInt8(sum / ((bottom - top) * (right - left)))
      }
    }
    return Page(width: w, height: h, grey: out)
  }

  /// Cuts out one line of writing, makes it level, and makes it dark on white.
  func cut(_ line: Line, tall: Int, room: Int) -> Page? {
    guard line.quad.count == 8 else { return nil }
    let q = line.quad
    let side = { (a: Int, b: Int) in hypot(q[b] - q[a], q[b + 1] - q[a + 1]) }
    let (high, long) = ((side(0, 6) + side(2, 4)) / 2, (side(0, 2) + side(6, 4)) / 2)
    guard high >= 3, long >= 2 else { return nil }
    let wide = min(4000, max(8, Int(long * Double(tall) / high)))
    var values = [Double](repeating: 0, count: wide * tall)
    // Two looks each way when the writing is large, so that nothing is missed between pixels.
    let looks = high > Double(tall) * 1.5 ? 2 : 1
    for y in 0..<tall {
      for x in 0..<wide {
        var sum = 0.0
        for i in 0..<looks {
          for j in 0..<looks {
            let v = (Double(y) + (Double(i) + 0.5) / Double(looks)) / Double(tall)
            let u = (Double(x) + (Double(j) + 0.5) / Double(looks)) / Double(wide)
            let px = (q[0] * (1 - u) + q[2] * u) * (1 - v) + (q[6] * (1 - u) + q[4] * u) * v
            let py = (q[1] * (1 - u) + q[3] * u) * (1 - v) + (q[7] * (1 - u) + q[5] * u) * v
            sum += at(px - 0.5, py - 0.5)
          }
        }
        let value = sum / Double(looks * looks)
        values[y * wide + x] = line.light ? 255 - value : value
      }
    }
    let sorted = values.sorted()
    let (low, paper) = (sorted[sorted.count / 50], sorted[sorted.count * 4 / 5])
    let range = max(1, paper - low)
    let (w, h) = (wide + room * 2, tall + room * 2)
    var out = [UInt8](repeating: 255, count: w * h)
    for y in 0..<tall {
      for x in 0..<wide {
        let value = (values[y * wide + x] - low) * 255 / range
        out[(y + room) * w + x + room] = UInt8(max(0, min(255, value)))
      }
    }
    return Page(width: w, height: h, grey: out)
  }

  private func at(_ x: Double, _ y: Double) -> Double {
    let (cx, cy) = (max(0, min(Double(width - 1), x)), max(0, min(Double(height - 1), y)))
    let (x0, y0) = (Int(cx), Int(cy))
    let (x1, y1) = (min(width - 1, x0 + 1), min(height - 1, y0 + 1))
    let (fx, fy) = (cx - Double(x0), cy - Double(y0))
    let top = Double(grey[y0 * width + x0]) * (1 - fx) + Double(grey[y0 * width + x1]) * fx
    let bottom = Double(grey[y1 * width + x0]) * (1 - fx) + Double(grey[y1 * width + x1]) * fx
    return top * (1 - fy) + bottom * fy
  }

  var image: CGImage? {
    guard let data = CGDataProvider(data: Data(grey) as CFData) else { return nil }
    return CGImage(
      width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: width,
      space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGBitmapInfo(rawValue: 0),
      provider: data, decode: nil, shouldInterpolate: false, intent: .defaultIntent)
  }

  /// Every word Vision can see. It works on the phone, with no connection.
  func words(smallest: Float = 0) -> [Word] {
    guard let image else { return [] }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["en-GB"]
    // Codes are not words, and must not be turned into them.
    request.usesLanguageCorrection = false
    request.minimumTextHeight = smallest
    try? VNImageRequestHandler(cgImage: image).perform([request])
    return (request.results ?? []).flatMap { found -> [Word] in
      guard let best = found.topCandidates(1).first else { return [] }
      let text = best.string
      var words: [Word] = []
      for range in text.split(separator: " ").map({ $0.startIndex..<$0.endIndex }) {
        let box = (try? best.boundingBox(for: range))?.boundingBox ?? found.boundingBox
        words.append(
          Word(
            text: String(text[range]),
            box: CGRect(
              x: box.minX * CGFloat(width), y: (1 - box.maxY) * CGFloat(height),
              width: box.width * CGFloat(width), height: box.height * CGFloat(height))))
      }
      return words
    }
  }
}

extension Page {
  /// Reads each line. Vision often sees nothing in a picture of one or two letters, so every line
  /// has a printed word put before it, and many lines go on one page. Of four ways tried on the
  /// sample rotas this was the most accurate and the fastest (docs/decisions/0018).
  func read(_ lines: [Line]) -> [String] {
    let (tall, room, together) = (40, 16, 24)
    let high = tall + room * 2
    let label = Page.label(tall: tall, high: high)
    return stride(from: 0, to: lines.count, by: together).flatMap { start -> [String] in
      let cuts = lines[start..<min(lines.count, start + together)].map {
        cut($0, tall: tall, room: room) ?? Page(width: 1, height: high, grey: [UInt8](repeating: 255, count: high))
      }
      let words = Page.stack(cuts, after: label).words()
      return cuts.indices.map { row in
        words.filter { Int($0.box.midY) / high == row }
          .sorted { $0.box.minX < $1.box.minX }
          .compactMap { word -> String? in
            guard word.box.midX < CGFloat(label.width) else { return word.text }
            // The printed word itself, or the two read as one.
            return word.text.split(separator: ":", maxSplits: 1).dropFirst().first.map(String.init)
          }
          .joined(separator: " ")
      }
    }
  }

  private static func label(tall: Int, high: Int) -> Page {
    let font = CTFontCreateWithName("Helvetica" as CFString, CGFloat(tall), nil)
    let key = NSAttributedString.Key(kCTFontAttributeName as String)
    let line = CTLineCreateWithAttributedString(
      NSAttributedString(string: "Shift:", attributes: [key: font]))
    let width = Int(CTLineGetTypographicBounds(line, nil, nil, nil)) + 20
    let blank = Page(width: width, height: high, grey: [UInt8](repeating: 255, count: width * high))
    return Page(size: CGSize(width: width, height: high)) { context in
      context.textPosition = CGPoint(x: 10, y: CGFloat(high) / 2 - CGFloat(tall) * 0.36)
      CTLineDraw(line, context)
    } ?? blank
  }

  /// One below another, each with the label on its left.
  private static func stack(_ cuts: [Page], after label: Page) -> Page {
    let width = label.width + (cuts.map(\.width).max() ?? 0)
    var grey: [UInt8] = []
    grey.reserveCapacity(width * label.height * cuts.count)
    for cut in cuts {
      for y in 0..<label.height {
        grey += label.grey[y * label.width..<(y + 1) * label.width]
        grey += cut.grey[y * cut.width..<(y + 1) * cut.width]
        grey += [UInt8](repeating: 255, count: width - label.width - cut.width)
      }
    }
    return Page(width: width, height: label.height * cuts.count, grey: grey)
  }
}
