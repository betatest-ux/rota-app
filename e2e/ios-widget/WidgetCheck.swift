import XCTest

/// Adds the Next shift widget to a simulator's home screen and checks that it shows what the app sent.
final class WidgetCheck: XCTestCase {
  let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  var step = 0

  /// Saves a picture and the screen's contents, so a failure can be understood afterwards.
  func record(_ name: String) {
    step += 1
    guard let folder = ProcessInfo.processInfo.environment["RESULTS"] else { return }
    let path = "\(folder)/widget-\(step)-\(name)"
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: path + ".png"))
    try? home.debugDescription.write(toFile: path + ".txt", atomically: true, encoding: .utf8)
  }

  func tap(_ element: XCUIElement, _ name: String) throws {
    let found = element.waitForExistence(timeout: 15)
    record(name)
    XCTAssertTrue(found, "Not found: \(name)")
    element.tap()
  }

  func labelled(_ query: XCUIElementQuery, _ text: String) -> XCUIElement {
    query.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
  }

  func testWidgetShowsWhatTheAppSent() throws {
    continueAfterFailure = false
    let app = XCUIApplication(bundleIdentifier: "com.socialcarekit.myshiftworkcalendar")
    app.launch()
    app.buttons["Open phone checks"].tap()
    let run = app.buttons["Run: Update the widget"]
    XCTAssertTrue(run.waitForExistence(timeout: 15))
    while !run.isHittable { app.swipeUp() }
    run.tap()
    XCTAssertTrue(labelled(app.staticTexts, "Sent ").waitForExistence(timeout: 15))

    XCUIDevice.shared.press(.home)
    let icon = home.icons["Preview"]
    XCTAssertTrue(icon.waitForExistence(timeout: 15))
    icon.press(forDuration: 1.5)
    try tap(home.buttons["Edit Home Screen"], "menu")
    try tap(home.buttons["Edit"], "editing")
    try tap(home.buttons["Add Widget"], "edit-menu")
    try tap(home.searchFields.firstMatch, "gallery")
    home.typeText("My Shift")
    try tap(labelled(home.collectionViews.cells, "My Shift Work Calendar"), "search")
    try tap(labelled(home.buttons, "Add Widget"), "preview")
    try tap(home.buttons["Done"], "added")
    sleep(3)
    record("home-screen")
    XCTAssertTrue(labelled(home.descendants(matching: .any), "Updated at").exists, "The widget does not show the time the app sent")
  }
}
