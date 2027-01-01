import ActivityKit
import AlarmKit
import ExpoModulesCore
import SwiftUI

public final class LoudAlarmModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LoudAlarm")

    Constant("isAvailable") { () -> Bool in
      if #available(iOS 26.0, *) { return true }
      return false
    }

    AsyncFunction("requestAsync") { () async throws -> Bool in
      guard #available(iOS 26.0, *) else { return false }
      return try await AlarmManager.shared.requestAuthorization() == .authorized
    }

    AsyncFunction("listAsync") { () throws -> [String] in
      guard #available(iOS 26.0, *) else { return [] }
      return try AlarmManager.shared.alarms.map { $0.id.uuidString.lowercased() }
    }

    AsyncFunction("scheduleAsync") { (id: String, at: Double, title: String, stop: String, sound: String) async throws in
      guard #available(iOS 26.0, *), let uuid = UUID(uuidString: id) else { throw NoAlarms() }
      let button = AlarmButton(text: LocalizedStringResource(stringLiteral: stop), textColor: .white, systemImageName: "stop.circle")
      let alert = AlarmPresentation.Alert(
        title: LocalizedStringResource(stringLiteral: title), stopButton: button)
      let attributes = AlarmAttributes(
        presentation: AlarmPresentation(alert: alert),
        metadata: ShiftAlarm(),
        tintColor: Color(red: 15 / 255, green: 82 / 255, blue: 87 / 255))
      _ = try await AlarmManager.shared.schedule(
        id: uuid,
        configuration: .alarm(
          schedule: .fixed(Date(timeIntervalSince1970: at / 1000)),
          attributes: attributes,
          sound: .named(sound)))
    }

    AsyncFunction("cancelAsync") { (id: String) throws in
      guard #available(iOS 26.0, *), let uuid = UUID(uuidString: id) else { return }
      try AlarmManager.shared.cancel(id: uuid)
    }
  }
}

@available(iOS 26.0, *)
private struct ShiftAlarm: AlarmMetadata {}

private final class NoAlarms: Exception {
  override var reason: String { "This iPhone cannot set alarms" }
}
