import XCTest

/// Adds the Next shift widget to a simulator's home screen and checks that it shows what the app sent.
final class WidgetCheck: PhoneTest {
  func testWidgetShowsWhatTheAppSent() {
    app.launch()
    openFromMore("Open phone checks")
    tapOurs("Run: Update the widget")
    XCTAssertTrue(labelled(app.staticTexts, "Sent ").waitForExistence(timeout: 15))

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
    XCTAssertTrue(labelled(home.descendants(matching: .any), "Updated at").exists, "The widget does not show the time the app sent")
  }
}
