import CommonCrypto
import ExpoModulesCore
import UIKit

public final class BackupFileModule: Module {
  private var saving: SavePicker?

  public func definition() -> ModuleDefinition {
    Name("BackupFile")

    AsyncFunction("createAsync") { (source: URL, _: String, promise: Promise) in
      guard self.saving == nil, let screen = self.appContext?.utilities?.currentViewController() else {
        throw notSaved("The screen is busy")
      }
      let data = try Data(contentsOf: source)
      // Moving, not copying, is what gives lasting access to the file where the user put it.
      let picker = UIDocumentPickerViewController(forExporting: [source], asCopy: false)
      let saving = SavePicker { url in
        self.saving = nil
        guard let url else {
          promise.resolve(nil)
          return
        }
        DispatchQueue.global(qos: .userInitiated).async {
          do {
            let target = try withAccess(to: url) {
              guard try read(url) == data else {
                throw notSaved("The file is different after saving")
              }
              return try bookmark(url)
            }
            promise.resolve(["target": target, "name": url.lastPathComponent])
          } catch {
            promise.reject(asException(error))
          }
        }
      }
      self.saving = saving
      picker.delegate = saving
      picker.presentationController?.delegate = saving
      screen.present(picker, animated: true)
    }
    .runOnQueue(.main)

    AsyncFunction("writeAsync") { (target: String, source: URL) -> String in
      // The app is usually on its way to the background, where it would otherwise be stopped.
      let task = UIApplication.shared.beginBackgroundTask(withName: "Backup")
      defer { UIApplication.shared.endBackgroundTask(task) }
      do {
        let data = try Data(contentsOf: source)
        var isStale = false
        guard let saved = Data(base64Encoded: target),
          let url = try? URL(resolvingBookmarkData: saved, bookmarkDataIsStale: &isStale),
          // The link follows a deleted file into the bin, where a backup is no use to anyone.
          !url.pathComponents.contains(".Trash")
        else {
          throw noAccess("The file cannot be found")
        }
        return try withAccess(to: url) {
          try write(data, to: url)
          guard try read(url) == data else {
            throw notSaved("The file is different after saving")
          }
          return isStale ? try bookmark(url) : target
        }
      } catch {
        throw asException(error)
      }
    }

    AsyncFunction("deriveKeyAsync") { (passphrase: String, salt: String, iterations: Int) -> String in
      let secret = Array(passphrase.utf8)
      let salt = bytes(fromHex: salt)
      var key = [UInt8](repeating: 0, count: 32)
      let status = secret.withUnsafeBufferPointer { pointer in
        pointer.withMemoryRebound(to: Int8.self) { characters in
          CCKeyDerivationPBKDF(
            CCPBKDFAlgorithm(kCCPBKDF2), characters.baseAddress, secret.count,
            salt, salt.count, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
            UInt32(iterations), &key, key.count)
        }
      }
      guard status == kCCSuccess else {
        throw notSaved("The key could not be made: \(status)")
      }
      return key.map { String(format: "%02x", $0) }.joined()
    }
  }
}

/// Answers once, however the "Save to" screen is closed.
private final class SavePicker: NSObject, UIDocumentPickerDelegate,
  UIAdaptivePresentationControllerDelegate
{
  private var onClose: ((URL?) -> Void)?

  init(onClose: @escaping (URL?) -> Void) {
    self.onClose = onClose
  }

  private func close(_ url: URL?) {
    let answer = onClose
    onClose = nil
    answer?(url)
  }

  func documentPicker(_: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    close(urls.first)
  }

  func documentPickerWasCancelled(_: UIDocumentPickerViewController) {
    close(nil)
  }

  func presentationControllerDidDismiss(_: UIPresentationController) {
    close(nil)
  }
}

private func withAccess<T>(to url: URL, _ work: () throws -> T) throws -> T {
  // False also means "no special access is needed", so let the work itself show any problem.
  let started = url.startAccessingSecurityScopedResource()
  defer {
    if started { url.stopAccessingSecurityScopedResource() }
  }
  return try work()
}

private func bookmark(_ url: URL) throws -> String {
  try url.bookmarkData(
    options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil
  ).base64EncodedString()
}

/// iCloud Drive and others may be using the file, so take turns with them.
private func write(_ data: Data, to url: URL) throws {
  var coordination: NSError?
  var result: Result<Void, Error> = .failure(notSaved("No turn to write"))
  NSFileCoordinator().coordinate(writingItemAt: url, options: .forReplacing, error: &coordination) { place in
    result = Result { try data.write(to: place) }
  }
  if let coordination { throw coordination }
  try result.get()
}

private func read(_ url: URL) throws -> Data {
  var coordination: NSError?
  var result: Result<Data, Error> = .failure(notSaved("No turn to read"))
  NSFileCoordinator().coordinate(readingItemAt: url, options: .withoutChanges, error: &coordination) { place in
    result = Result { try Data(contentsOf: place) }
  }
  if let coordination { throw coordination }
  return try result.get()
}

private func bytes(fromHex hex: String) -> [UInt8] {
  let digits = hex.compactMap { $0.hexDigitValue }
  return stride(from: 0, to: digits.count - 1, by: 2).map { UInt8(digits[$0] * 16 + digits[$0 + 1]) }
}

private func asException(_ error: Error) -> Exception {
  if let exception = error as? Exception { return exception }
  let found = error as NSError
  let lostAccess = [
    NSFileReadNoPermissionError, NSFileWriteNoPermissionError, NSFileNoSuchFileError,
    NSFileReadNoSuchFileError,
  ]
  if found.domain == NSCocoaErrorDomain && lostAccess.contains(found.code) {
    return noAccess(found.localizedDescription)
  }
  return notSaved(found.localizedDescription)
}

private func noAccess(_ detail: String) -> Exception {
  Exception(name: "NoAccess", description: detail, code: "ERR_NO_ACCESS")
}

private func notSaved(_ detail: String) -> Exception {
  Exception(name: "NotSaved", description: detail, code: "ERR_NOT_SAVED")
}
