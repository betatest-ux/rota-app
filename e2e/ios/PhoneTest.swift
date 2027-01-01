import XCTest

/// What the iPhone tests share. Maestro cannot reach the home screen's menus or the Files screens.
class PhoneTest: XCTestCase {
  let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let app = XCUIApplication(bundleIdentifier: "com.socialcarekit.myshiftworkcalendar")
  private var step = 0

  override func setUp() {
    continueAfterFailure = false
  }

  /// Saves a picture and the screen's contents, so a failure can be understood afterwards.
  func record(_ name: String, in screen: XCUIApplication) {
    step += 1
    guard let folder = ProcessInfo.processInfo.environment["RESULTS"] else { return }
    let path = "\(folder)/\(type(of: self))-\(step)-\(name)"
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: path + ".png"))
    try? screen.debugDescription.write(toFile: path + ".txt", atomically: true, encoding: .utf8)
  }

  func tap(_ element: XCUIElement, _ name: String, in screen: XCUIApplication) {
    let found = element.waitForExistence(timeout: 15)
    record(name, in: screen)
    XCTAssertTrue(found, "Not found: \(name)")
    element.tap()
  }

  /// Scrolls down to a button of our own and taps it.
  func tapOurs(_ label: String) {
    let button = app.buttons[label]
    // Long, because a new simulator can take most of a minute to open the app.
    let found = button.waitForExistence(timeout: 60)
    if !found { record("missing", in: app) }
    XCTAssertTrue(found, "Not found: \(label)")
    for _ in 0..<10 where !button.isHittable { app.swipeUp() }
    button.tap()
  }

  /// Goes through the first screens on a new phone.
  func setUpIfNew() {
    let job = app.textFields["Job or workplace"]
    let more = labelled(app.buttons, "More")
    // Long, because a new simulator can take most of a minute to open the app.
    for _ in 0..<60 where !job.exists && !more.exists { sleep(1) }
    if job.exists {
      job.tap()
      job.typeText("Oak House")
      tapOurs("Next")
      tapOurs("Next")
      tapOurs("No, I will add shifts myself")
    }
  }

  func openFromMore(_ label: String) {
    setUpIfNew()
    tap(labelled(app.buttons, "More"), "more", in: app)
    tapOurs(label)
  }

  func labelled(_ query: XCUIElementQuery, _ text: String) -> XCUIElement {
    query.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
  }
}
