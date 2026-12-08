import AppKit
import ApplicationServices
import Foundation

let knownBundleIDs: Set<String> = [
    "com.apple.mobilephone",
    "com.apple.FaceTime",
    "com.apple.FaceTime.FaceTimeNotificationExtension",
    "com.apple.CoreServicesUIAgent",
    "com.apple.UIKitSystem",
    "com.apple.facetime.NotificationViewBridgeService",
    "com.apple.notificationcenterui",
]

let knownProcessNames: Set<String> = [
    "Phone",
    "FaceTime",
    "CoreServicesUIAgent",
    "UIKitSystem",
    "FaceTimeNotificationViewBridge",
    "FaceTimeNotificationViewBridgeService",
    "FaceTimeNotificationExtension",
    "NotificationCenter",
    "Notification Center",
]

private let maximumNodesPerProcess = 400
private let maximumDepth = 12
// Menus are never call UI; pruning them keeps banner rows inside the node budget
// (found live: Answer at BFS index 194 behind ~150 menu nodes).
private let prunedRoles: Set<String> = [kAXMenuBarRole as String, kAXMenuRole as String, kAXMenuBarItemRole as String]
private let messagingTimeout: Float = 0.35

private func copyAttribute(_ element: AXUIElement, _ attribute: CFString) -> AnyObject? {
    var value: CFTypeRef?
    guard AXUIElementCopyAttributeValue(element, attribute, &value) == .success else { return nil }
    return value
}

private func textAttribute(_ element: AXUIElement, _ attribute: CFString) -> String {
    guard let value = copyAttribute(element, attribute) else { return "" }
    if let string = value as? String { return String(string.prefix(240)) }
    if let number = value as? NSNumber { return String(number.stringValue.prefix(240)) }
    return ""
}

private func boolAttribute(_ element: AXUIElement, _ attribute: CFString) -> Bool {
    (copyAttribute(element, attribute) as? NSNumber)?.boolValue ?? false
}

private func actionNames(_ element: AXUIElement) -> [String] {
    var names: CFArray?
    guard AXUIElementCopyActionNames(element, &names) == .success else { return [] }
    return names as? [String] ?? []
}

private func children(_ element: AXUIElement) -> [AXUIElement] {
    copyAttribute(element, kAXChildrenAttribute as CFString) as? [AXUIElement] ?? []
}

private func readNode(_ element: AXUIElement, parentIndex: Int?) -> AXNode {
    AXNode(
        element: element,
        role: textAttribute(element, kAXRoleAttribute as CFString),
        identifier: textAttribute(element, kAXIdentifierAttribute as CFString),
        title: textAttribute(element, kAXTitleAttribute as CFString),
        description: textAttribute(element, kAXDescriptionAttribute as CFString),
        value: textAttribute(element, kAXValueAttribute as CFString),
        help: textAttribute(element, kAXHelpAttribute as CFString),
        enabled: boolAttribute(element, kAXEnabledAttribute as CFString),
        actions: actionNames(element),
        parentIndex: parentIndex
    )
}

private func discoverApplications() -> [NSRunningApplication] {
    // NSWorkspace.runningApplications refreshes only when the main AppKit run
    // loop runs. The async gRPC daemon has no such loop, so its startup snapshot
    // can permanently omit the FaceTime helper launched by the first call.
    // Enumerate live PIDs before resolving only known call-UI executables.
    let capacity = max(Int(proc_listallpids(nil, 0)) + 128, 256)
    var pids = [pid_t](repeating: 0, count: capacity)
    let count = pids.withUnsafeMutableBytes { bytes in
        proc_listallpids(bytes.baseAddress, Int32(bytes.count))
    }
    guard count > 0 else { return [] }
    let livePIDs = Set(pids.prefix(min(Int(count), capacity)))
    let fresh = livePIDs.compactMap { pid -> NSRunningApplication? in
        var path = [CChar](repeating: 0, count: 4 * Int(MAXPATHLEN))
        guard proc_pidpath(pid, &path, UInt32(path.count)) > 0 else { return nil }
        let executable = URL(fileURLWithPath: String(cString: path)).lastPathComponent
        guard knownProcessNames.contains(executable) else { return nil }
        return NSRunningApplication(processIdentifier: pid)
    }
    var seen = Set<pid_t>()
    return (fresh + NSWorkspace.shared.runningApplications).filter { application in
        let bundleID = application.bundleIdentifier ?? ""
        let name = application.localizedName ?? ""
        let known = knownBundleIDs.contains(bundleID) || knownProcessNames.contains(name)
        return known && livePIDs.contains(application.processIdentifier)
            && seen.insert(application.processIdentifier).inserted
    }
}

func scanAccessibility() -> AXSnapshot {
    let surfaces = discoverApplications().map { application -> AXSurface in
        let root = AXUIElementCreateApplication(application.processIdentifier)
        AXUIElementSetMessagingTimeout(root, messagingTimeout)
        var queue: [(AXUIElement, Int, Int?)] = [(root, 0, nil)]
        var cursor = 0
        var nodes: [AXNode] = []
        while cursor < queue.count && nodes.count < maximumNodesPerProcess {
            let (element, depth, parentIndex) = queue[cursor]
            cursor += 1
            let nodeIndex = nodes.count
            let node = readNode(element, parentIndex: parentIndex)
            nodes.append(node)
            if depth >= maximumDepth || prunedRoles.contains(node.role) { continue }
            for child in children(element) where queue.count < maximumNodesPerProcess {
                queue.append((child, depth + 1, nodeIndex))
            }
        }
        return AXSurface(
            pid: application.processIdentifier,
            process: application.localizedName ?? "unknown",
            bundleID: application.bundleIdentifier ?? "",
            nodes: nodes
        )
    }
    return AXSnapshot(surfaces: surfaces)
}

func sanitizedAccessibilitySnapshot(target: TargetIdentity) -> [[String: Any]] {
    let keywords = ["accept", "answer", "audio", "call", "facetime", "decline", "voicemail", "communication", "<authorized-e164>", "<authorized-contact>"]
    return scanAccessibility().surfaces.flatMap { surface in
        surface.nodes.compactMap { node -> [String: Any]? in
            let redacted = node.texts.map { text in
                var value = text
                    .replacingOccurrences(of: target.handle, with: "<authorized-e164>")
                    .replacingOccurrences(of: target.digits, with: "<authorized-e164>")
                if let displayName = target.contactDisplayName {
                    value = value.replacingOccurrences(
                        of: displayName,
                        with: "<authorized-contact>",
                        options: [.caseInsensitive, .diacriticInsensitive]
                    )
                }
                return value
            }
            let matchingTexts = redacted.filter { text in
                keywords.contains { semanticContains(text, $0) }
            }
            guard !matchingTexts.isEmpty else { return nil }
            return [
                "bundleID": surface.bundleID,
                "process": surface.process,
                "role": node.role,
                "identifier": node.identifier,
                "parentIndex": node.parentIndex.map { $0 as Any } ?? NSNull(),
                "enabled": node.enabled,
                "texts": matchingTexts,
                "actions": node.actions,
            ]
        }
    }
}
