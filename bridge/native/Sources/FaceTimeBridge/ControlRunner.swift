import ApplicationServices
import Foundation

struct ControlEvidence: Sendable {
  let ok: Bool
  let state: String
  let authorized: Bool
  let action: String?
  let errorCode: String?
  let message: String
}

enum ControlRunnerError: Error {
  case missingAuthorizedCallerE164
  case invalidAuthorizedCallerE164
}

struct ControlRunner: Sendable {
  static let authorizedCallerEnvironmentKey = "FACETIME_BRIDGE_AUTHORIZED_CALLER_E164"
  static let additionalCallerEnvironmentKey = "FACETIME_BRIDGE_ADDITIONAL_CALLER_E164"

  func run(_ command: ControlCommand) throws -> ControlEvidence {
    let targets = try loadTargets()
    let target = targets[0]
    guard AXIsProcessTrusted() else {
      return ControlEvidence(
        ok: false,
        state: "unknown",
        authorized: false,
        action: nil,
        errorCode: "ACCESSIBILITY_NOT_TRUSTED",
        message: "manual Accessibility approval is required for facetime-bridge"
      )
    }
    let result: ControlResult
    switch command {
    case .probe: result = probeAllowedCallers(targets)
    case .call: result = callTarget(target)
    case .answer: result = answerAllowedCallers(targets)
    case .hangup: result = hangupTarget(target)
    }
    return ControlEvidence(
      ok: result.ok,
      state: result.state.rawValue,
      authorized: result.authorized,
      action: result.action?.rawValue,
      errorCode: result.errorCode,
      message: result.message
    )
  }

  func loadTarget(
    environment: [String: String] = ProcessInfo.processInfo.environment
  ) throws -> TargetIdentity {
    guard let handle = environment[Self.authorizedCallerEnvironmentKey] else {
      throw ControlRunnerError.missingAuthorizedCallerE164
    }
    guard let target = try? TargetIdentity(handle: handle) else {
      throw ControlRunnerError.invalidAuthorizedCallerE164
    }
    guard let displayName = uniqueContactDisplayName(for: target) else {
      return target
    }
    return try TargetIdentity(handle: handle, contactDisplayName: displayName)
  }

  func loadTargets(
    environment: [String: String] = ProcessInfo.processInfo.environment
  ) throws -> [TargetIdentity] {
    let primary = try loadTarget(environment: environment)
    guard let additional = environment[Self.additionalCallerEnvironmentKey] else {
      return [primary]
    }
    guard additional != primary.handle, let target = try? TargetIdentity(handle: additional) else {
      throw ControlRunnerError.invalidAuthorizedCallerE164
    }
    guard let displayName = uniqueContactDisplayName(for: target) else {
      return [primary, target]
    }
    return [primary, try TargetIdentity(handle: additional, contactDisplayName: displayName)]
  }
}
