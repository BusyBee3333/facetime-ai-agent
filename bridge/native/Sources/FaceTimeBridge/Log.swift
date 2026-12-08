import Foundation

private let flightDirectory = "/tmp/facetime-bridge-flight"

private let logStamp = Date.ISO8601FormatStyle(includingFractionalSeconds: true)

nonisolated(unsafe) private var lastIncomingSignature = ""
nonisolated(unsafe) private var lastSurfaceSignature = ""

// Capture the SAME scan that the controller classified, including failed
// authorization. Names, numbers, and arbitrary notification text are omitted.
// This runs continuously in the daemon; a test no longer depends on a terminal
// watcher happening to be active while the phone rings.
func logIncomingObservation(_ snapshot: AXSnapshot, target: TargetIdentity?, evidence: StateEvidence) {
  let surfaces = snapshot.surfaces.filter { incomingNotificationBundleIDs.contains($0.bundleID) }
  let surfaceSignature = surfaces.map { "\($0.bundleID):\($0.pid):\($0.nodes.count)" }.sorted().joined(separator: ",")
  if surfaceSignature != lastSurfaceSignature {
    lastSurfaceSignature = surfaceSignature
    ftbLog("incoming surfaces: \(surfaceSignature)")
  }
  let answers = surfaces.flatMap(\.nodes).filter { semanticAction($0, labels: notificationAnswerLabels) }.count
  guard answers > 0 else { lastIncomingSignature = ""; return }
  let signature = "\(evidence.state):\(evidence.authorized):\(answers)"
  guard signature != lastIncomingSignature else { return }
  lastIncomingSignature = signature
  ftbLog("incoming: state=\(evidence.state) authorized=\(evidence.authorized) answers=\(answers)")
  let rows: [[String: Any]] = surfaces.map { surface in
    ["bundleID": surface.bundleID, "nodes": surface.nodes.enumerated().map { index, node -> [String: Any] in
      ["index": index, "parentIndex": node.parentIndex.map { $0 as Any } ?? NSNull(),
       "role": node.role, "enabled": node.enabled,
       "targetMatched": node.texts.contains { identifiesIncomingCaller($0, target: target) },
       "labels": ["FACETIME_NOTIFICATION", "Answer", "Accept Audio Call", "FaceTime Audio", "Decline", "Missed FaceTime", "Call Ended"].filter { label in node.texts.contains { semanticContains($0, label) } }]
    }]
  }
  do {
    try FileManager.default.createDirectory(atPath: flightDirectory, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    let data = try JSONSerialization.data(withJSONObject: rows, options: [.sortedKeys])
    try data.write(to: URL(fileURLWithPath: "\(flightDirectory)/latest-incoming.json"), options: .atomic)
  } catch { ftbLog("incoming: diagnostic capture failed") }
}

func ftbLog(_ message: String) {
  FileHandle.standardError.write(Data("\(Date().formatted(logStamp)) \(message)\n".utf8))
}

/// Writes a sanitized AX snapshot to the flight directory so a failed
/// confirmation can be diagnosed after the call UI is gone.
func dumpFlightSnapshot(target: TargetIdentity, reason: String) {
  let rows = sanitizedAccessibilitySnapshot(target: target)
  guard let data = try? JSONSerialization.data(withJSONObject: rows, options: [.prettyPrinted]) else {
    ftbLog("flight: snapshot serialization failed reason=\(reason)")
    return
  }
  let stamp = Date().formatted(logStamp).replacingOccurrences(of: ":", with: "-")
  let path = "\(flightDirectory)/\(stamp)-\(reason).json"
  do {
    try FileManager.default.createDirectory(atPath: flightDirectory, withIntermediateDirectories: true)
    try data.write(to: URL(fileURLWithPath: path))
    ftbLog("flight: wrote \(path) (\(rows.count) nodes)")
  } catch {
    ftbLog("flight: write failed reason=\(reason) error=\(error)")
  }
}
