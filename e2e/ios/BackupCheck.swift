import XCTest

/// Keeps a backup in the Files app, then checks that the app can still save to it after a restart.
final class BackupCheck: PhoneTest {
  /// Older messages go when a button is pressed, so this one is always new.
  private func expect(_ text: String, _ name: String, within seconds: TimeInterval = 30) {
    let started = Date()
    let found = labelled(app.staticTexts, text).waitForExistence(timeout: seconds)
    print("TOOK \(name): \(Int(Date().timeIntervalSince(started))) seconds, found: \(found)")
    record(name, in: app)
    XCTAssertTrue(found, "Not shown: \(text)")
  }

  /// Saves in "On My iPhone". Returns true if there was an older file there to replace.
  @discardableResult
  private func chooseFile() -> Bool {
    let another = app.buttons["Choose another place"]
    tapOurs(another.waitForExistence(timeout: 3) ? "Choose another place" : "Choose where to keep it")
    tap(app.buttons["Save"].firstMatch, "save-to", in: app)
    let replace = app.buttons["Replace"].firstMatch
    guard replace.waitForExistence(timeout: 5) else { return false }
    record("replace", in: app)
    replace.tap()
    return true
  }

  /// Files deletes the older file when it replaces one, so our names must never clash.
  func testASecondFileNeverReplacesTheFirst() {
    app.launch()
    openFromMore("Back up or restore")
    chooseFile()
    expect("Backed up.", "first", within: 150)
    XCTAssertFalse(chooseFile(), "Files offered to replace the older backup")
    expect("Backed up.", "second", within: 150)
  }

  func testChosenFileIsSavedToAgainAfterARestart() {
    app.launch()
    openFromMore("Back up or restore")
    chooseFile()
    expect("Backed up.", "chosen", within: 150)

    app.terminate()
    app.launch()
    openFromMore("Back up or restore")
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
