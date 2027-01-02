import Foundation

// Tries the iPhone's text reader on sample rotas, on a Mac. See scripts/reading/score.sh.
// small <picture> <out>: writes the small copy. read <picture> <boxes.json> <out.json>: reads it.

struct Input: Decodable { let quad: [Double]; let light: Bool }

let arguments = CommandLine.arguments
guard let (page, _) = Page.open(URL(fileURLWithPath: arguments[2]), page: 0) else { fatalError("Cannot open") }

if arguments[1] == "small" {
  let small = page.small(longest: 1800)
  try! Data(small.grey).write(to: URL(fileURLWithPath: arguments[3]))
  print(small.width, small.height, page.width)
} else {
  let lines = try! JSONDecoder().decode([Input].self, from: Data(contentsOf: URL(fileURLWithPath: arguments[3])))
    .map { Page.Line(quad: $0.quad, light: $0.light) }
  let start = Date()
  let read = page.read(lines)
  FileHandle.standardError.write("\(Int(Date().timeIntervalSince(start) * 1000)) ms\n".data(using: .utf8)!)
  try! JSONEncoder().encode(read).write(to: URL(fileURLWithPath: arguments[4]))
}
