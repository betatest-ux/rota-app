import ExpoModulesCore
import Vision

struct LineRecord: Record {
  @Field var quad: [Double] = []
  @Field var light = false
}

public final class ReadRotaModule: Module {
  /// Only one at a time, as a big picture takes a lot of memory.
  private var page: Page?

  public func definition() -> ModuleDefinition {
    Name("ReadRota")

    AsyncFunction("openAsync") { (url: URL, number: Int, longest: Int) throws -> [String: Any] in
      guard let (page, pages) = Page.open(url, page: number) else { throw CannotOpen() }
      self.page = page
      let small = page.small(longest: longest)
      return [
        "pages": pages, "width": page.width, "height": page.height,
        "small": ["width": small.width, "height": small.height, "grey": Data(small.grey)],
      ]
    }

    AsyncFunction("readAsync") { (lines: [LineRecord]) throws -> [String] in
      guard let page = self.page else { throw CannotOpen() }
      return page.read(lines.map { Page.Line(quad: $0.quad, light: $0.light) })
    }

    AsyncFunction("wordsAsync") { () throws -> [[String: Any]] in
      guard let page = self.page else { throw CannotOpen() }
      return page.words().map {
        ["text": $0.text, "x0": $0.box.minX, "y0": $0.box.minY, "x1": $0.box.maxX, "y1": $0.box.maxY]
      }
    }

    AsyncFunction("codeAsync") { () throws -> String? in
      guard let image = self.page?.image else { throw CannotOpen() }
      let request = VNDetectBarcodesRequest()
      request.symbologies = [.qr]
      try VNImageRequestHandler(cgImage: image).perform([request])
      return request.results?.compactMap(\.payloadStringValue).first
    }

    Function("close") { self.page = nil }

    AsyncFunction("savePictureAsync") { (pdf: URL, picture: URL, width: Int) throws in
      guard let sheet = CGPDFDocument(pdf as CFURL)?.page(at: 1) else { throw CannotOpen() }
      let box = sheet.getBoxRect(.cropBox)
      let scale = CGFloat(width) / box.width
      let size = CGSize(width: CGFloat(width), height: (box.height * scale).rounded())
      let format = UIGraphicsImageRendererFormat()
      format.scale = 1
      format.opaque = true
      let data = UIGraphicsImageRenderer(size: size, format: format).pngData { context in
        UIColor.white.setFill()
        context.fill(CGRect(origin: .zero, size: size))
        // A PDF counts up from the bottom of the page.
        context.cgContext.translateBy(x: 0, y: size.height)
        context.cgContext.scaleBy(x: scale, y: -scale)
        context.cgContext.translateBy(x: -box.minX, y: -box.minY)
        context.cgContext.drawPDFPage(sheet)
      }
      try data.write(to: picture)
    }
  }
}

private final class CannotOpen: Exception {
  override var code: String { "ERR_CANNOT_OPEN" }
  override var reason: String { "This file is not a picture or PDF that can be read" }
}
