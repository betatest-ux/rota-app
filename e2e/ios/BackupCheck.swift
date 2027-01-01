import XCTest

/// Keeps a backup in the Files app, then checks that the app can still save to it after a restart.
final class BackupCheck: PhoneTest {
  /// Older messages go when a button is pressed, so this one is always new.
  private func expect(_ text: String, _ name: String) {
    let found = labelled(app.staticTexts, text).waitForExistence(timeout: 30)
    record(name, in: app)
    XCTAssertTrue(found, "Not shown: \(text)")
  }

  func testChosenFileIsSavedToAgainAfterARestart() {
    app.launch()
    tapOurs("Back up or restore")
    // An earlier try may have chosen a file already.
    let another = app.buttons["Choose another place"]
    tapOurs(another.waitForExistence(timeout: 3) ? "Choose another place" : "Choose where to keep it")
    tap(app.buttons["Save"].firstMatch, "save-to", in: app)
    // The simulator keeps its files from an earlier try.
    let replace = app.buttons["Replace"].firstMatch
    if replace.waitForExistence(timeout: 3) { replace.tap() }
    expect("Backed up.", "chosen")

    app.terminate()
    app.launch()
    tapOurs("Back up or restore")
    expect("Your rota is kept in", "after-restart")
    tapOurs("Back up now")
    expect("Backed up.", "saved-again")

    tapOurs("Open a backup file")
    // It starts on Recents, which is empty on a new phone.
    tap(app.buttons["Browse"].firstMatch, "recents", in: app)
    let file = labelled(app.cells, "My Shift Work Calendar")
    if !file.waitForExistence(timeout: 5) {
      tap(labelled(app.cells, "On My iPhone"), "places", in: app)
    }
    tap(file, "open", in: app)
    let open = app.buttons["Open"].firstMatch
    if open.waitForExistence(timeout: 3) { open.tap() }
    expect("In this backup", "preview")
  }
}
