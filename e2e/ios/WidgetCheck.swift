import XCTest

/// Adds the Next shift widget to a simulator's home screen and checks that it shows a shift from the app.
final class WidgetCheck: PhoneTest {
  func testWidgetShowsTheNextShift() {
    app.launch()
    setUpIfNew()
    tapOurs("Add shifts")
    let tomorrow = Date().addingTimeInterval(86_400)
    let london = DateFormatter()
    london.locale = Locale(identifier: "en_GB")
    london.timeZone = TimeZone(identifier: "Europe/London")
    london.dateFormat = "EEEE d MMMM"
    let day = labelled(app.buttons, london.string(from: tomorrow))
    for _ in 0..<5 where !day.isHittable { app.swipeUp() }
    // On a second try the shift is there already, and another tap would take it off.
    if day.label.contains("no shifts") { tap(day, "day", in: app) }
    tapOurs("Done")
    // The widget is told a moment after a change.
    sleep(3)
    record("shift", in: app)

    XCUIDevice.shared.press(.home)
    let icon = home.icons["Preview"]
    XCTAssertTrue(icon.waitForExistence(timeout: 15))
    icon.press(forDuration: 1.5)
    tap(home.buttons["Edit Home Screen"], "menu", in: home)
    tap(home.buttons["Edit"], "editing", in: home)
    tap(home.buttons["Add Widget"], "edit-menu", in: home)
    tap(home.searchFields.firstMatch, "gallery", in: home)
    home.typeText("My Shift")
    tap(labelled(home.collectionViews.cells, "My Shift Work Calendar"), "search", in: home)
    tap(labelled(home.buttons, "Add Widget"), "preview", in: home)
    tap(home.buttons["Done"], "added", in: home)
    sleep(3)
    record("home-screen", in: home)
    let shown = labelled(home.descendants(matching: .any), "Tomorrow, ")
    XCTAssertTrue(shown.waitForExistence(timeout: 10), "The widget does not show the next shift")
  }
}
