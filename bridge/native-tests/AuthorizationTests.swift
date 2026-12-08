import AppKit
import ApplicationServices
import Foundation

private func require(_ condition: @autoclosure () -> Bool, _ message: String) {
    guard condition() else {
        FileHandle.standardError.write(Data("FAIL: \(message)\n".utf8))
        exit(1)
    }
}

private func node(
    role: String = "AXGenericElement",
    title: String = "",
    description: String = "",
    value: String = "",
    help: String = "",
    identifier: String = "",
    enabled: Bool = true,
    actions: [String] = [],
    parentIndex: Int? = nil
) -> AXNode {
    AXNode(
        element: AXUIElementCreateSystemWide(),
        role: role,
        identifier: identifier,
        title: title,
        description: description,
        value: value,
        help: help,
        enabled: enabled,
        actions: actions,
        parentIndex: parentIndex
    )
}

private func surface(_ nodes: [AXNode]) -> AXSurface {
    AXSurface(pid: 1, process: "NotificationCenter", bundleID: "com.apple.notificationcenterui", nodes: nodes)
}

@main
struct AuthorizationTests {
    static func main() throws {
        if CommandLine.arguments.contains("--discovery-child") {
            let app = NSApplication.shared
            app.setActivationPolicy(.prohibited)
            app.finishLaunching()
            try Data().write(to: URL(fileURLWithPath: CommandLine.arguments.last!))
            app.run()
            return
        }
        if CommandLine.arguments.contains("--discovery-test") {
            try lateApplicationDiscovery()
            return
        }
        let target = try TargetIdentity(handle: "+15550101001")
        let namedTarget = try TargetIdentity(handle: "+15550101001", contactDisplayName: "Example User")
        let other = try TargetIdentity(handle: "+15550101002")
        let minimum = try TargetIdentity(handle: "+12345678")
        let callerEnvironment = [
            ControlRunner.authorizedCallerEnvironmentKey: target.handle,
            ControlRunner.additionalCallerEnvironmentKey: other.handle,
        ]
        let callers = try ControlRunner().loadTargets(environment: callerEnvironment)
        require(callers.map(\.handle) == [target.handle, other.handle],
                "both exact caller identities must be loaded without replacing the primary")
        require((try? ControlRunner().loadTargets(environment: [
            ControlRunner.authorizedCallerEnvironmentKey: target.handle,
            ControlRunner.additionalCallerEnvironmentKey: target.handle,
        ]))?.count == nil, "duplicate caller authority must fail closed")
        require((try? ControlRunner().loadTargets(environment: [
            ControlRunner.authorizedCallerEnvironmentKey: target.handle,
            ControlRunner.additionalCallerEnvironmentKey: "5550101002",
        ]))?.count == nil, "non-E.164 additional caller must fail closed")

        // Captured on macOS 15 after a successful Answer press: FaceTime, not
        // Phone, exposes the identity-less in-call communication-audio button.
        let liveAudioControl = node(role: "AXButton", description: "communication audio",
                                    actions: ["AXPress"], parentIndex: 2)
        let liveFaceTime = AXSurface(pid: 42, process: "FaceTime", bundleID: "com.apple.FaceTime",
                                     nodes: [liveAudioControl])
        let liveEvidence = state(of: liveFaceTime, target: namedTarget)
        require(liveEvidence.state == .connected, "FaceTime in-call control must report connected")
        require(!liveEvidence.authorized, "identity-less call UI requires prior answer authority")
        let recents = AXSurface(pid: 42, process: "FaceTime", bundleID: "com.apple.FaceTime",
                               nodes: [node(role: "AXButton", description: "New FaceTime", actions: ["AXPress"])])
        require(state(of: AXSnapshot(surfaces: [recents]), target: namedTarget).state == .idle,
                "returning to FaceTime recents must end the connected state")
        let duplicateControls = AXSurface(pid: 42, process: "FaceTime", bundleID: "com.apple.FaceTime",
                                         nodes: [liveAudioControl, liveAudioControl])
        require(state(of: duplicateControls, target: namedTarget).state != .connected,
                "ambiguous in-call controls must fail closed")
        let disabledControl = AXSurface(pid: 42, process: "FaceTime", bundleID: "com.apple.FaceTime",
            nodes: [node(role: "AXButton", description: "communication audio", enabled: false, actions: ["AXPress"])])
        require(state(of: disabledControl, target: namedTarget).state != .connected,
                "disabled in-call control does not prove a live call")

        require(identifiesTarget(target.handle, target: target), "exact E.164 identity must authorize")
        require(identifiesTarget("+1 (555) 010-1001", target: target), "full digit-normalized identity must authorize")
        require(!identifiesTarget("(555) 010-1001", target: target), "national suffix must not authorize")
        require(!identifiesTarget("Untrusted Display Label", target: target), "display text must not authorize")
        require(!identifiesTarget(other.handle, target: target), "different E.164 identity must not authorize")
        require(
            !identifiesTarget("attacker+15550101001@example.invalid", target: target),
            "an email containing the authorized digits must not authorize"
        )
        require(identifiesTarget(minimum.handle, target: minimum), "minimum-length valid E.164 identity must authorize")

        let namedCaller = node(value: "Example User, FaceTime Audio", parentIndex: 0)
        let namedAnswer = node(
            role: kAXButtonRole as String,
            description: "Answer",
            actions: [kAXPressAction as String],
            parentIndex: 0
        )
        let nearName = node(value: "Example User Jr, FaceTime Audio", parentIndex: 0)
        let pendingCall = AXSnapshot(surfaces: [liveFaceTime, surface([namedCaller, namedAnswer])])
        let pendingEvidence = state(of: pendingCall, target: namedTarget)
        require(pendingEvidence.state == .ringing && pendingEvidence.authorized,
                "live Answer banner must take precedence over FaceTime's pre-answer audio control")
        let unverifiedPendingCall = AXSnapshot(surfaces: [liveFaceTime, surface([nearName, namedAnswer])])
        require(state(of: unverifiedPendingCall, target: namedTarget).state != .connected,
                "unverified pending Answer banner cannot be treated as an established call")
        require(
            authorizedIncomingNodes(on: surface([namedCaller, namedAnswer]), target: namedTarget).count == 1,
            "one unique contact label derived from the exact E.164 identity must authorize its Answer card"
        )
        require(
            authorizedIncomingNodes(on: surface([nearName, namedAnswer]), target: namedTarget).isEmpty,
            "a longer display name must not inherit the authorized contact label"
        )
        require(
            authorizedIncomingNodes(on: surface([namedCaller, namedAnswer]), target: target).isEmpty,
            "display text must not authorize without a locally resolved contact mapping"
        )

        let splitNotificationIdentity = node(value: "Example User", parentIndex: 0)
        let splitNotificationAudio = node(value: "FaceTime Audio", parentIndex: 0)
        require(
            authorizedIncomingNodes(
                on: surface([splitNotificationIdentity, splitNotificationAudio, namedAnswer]),
                target: namedTarget
            ).count == 1,
            "split Notification Center caller, audio, and Answer siblings must authorize one exact card"
        )
        let otherCardAnswer = node(
            role: kAXButtonRole as String,
            description: "Answer",
            actions: [kAXPressAction as String],
            parentIndex: 1
        )
        require(
            authorizedIncomingNodes(
                on: surface([splitNotificationIdentity, splitNotificationAudio, otherCardAnswer]),
                target: namedTarget
            ).isEmpty,
            "split Notification Center signals from different cards must fail closed"
        )

        let splitNamedCaller = node(value: "Example User")
        let wrappedCaller = node(value: "\u{202a}Example User\u{202c}", parentIndex: 0)
        let duplicateAudioIcon = node(role: "AXImage", description: "FaceTime Audio", parentIndex: 0)
        require(
            authorizedIncomingNodes(on: surface([wrappedCaller, splitNotificationAudio, duplicateAudioIcon, namedAnswer]), target: namedTarget).count == 1,
            "Apple bidi-wrapped caller label and duplicate audio icon must still match the authorized card"
        )
        let nestedBanner = surface([
            node(role: "AXGroup", description: "FACETIME_NOTIFICATION"),
            node(role: "AXGroup", parentIndex: 0),
            node(role: "AXStaticText", value: "\u{202a}Example User\u{202c}", parentIndex: 1),
            node(role: "AXImage", description: "FaceTime Audio", parentIndex: 1),
            node(role: "AXStaticText", value: "FaceTime Audio", parentIndex: 1),
            node(role: "AXGroup", parentIndex: 0),
            node(role: "AXButton", description: "Answer", actions: ["AXPress"], parentIndex: 5),
        ])
        require(authorizedIncomingNodes(on: nestedBanner, target: namedTarget).count == 1, "nested live banner must bind Answer to its own caller")
        require(authorizedIncomingNodes(on: nestedBanner, target: other).isEmpty, "wrong caller must never inherit the nested Answer")
        require(authorizedIncomingNodes(on: nestedBanner, target: target).isEmpty, "a name requires an existing exact local mapping")
        let crossBanner = surface([
            node(role: "AXGroup", description: "FACETIME_NOTIFICATION"),
            node(role: "AXStaticText", value: "Example User", parentIndex: 0),
            node(role: "AXStaticText", value: "FaceTime Audio", parentIndex: 0),
            node(role: "AXGroup", description: "FACETIME_NOTIFICATION"),
            node(role: "AXButton", description: "Answer", actions: ["AXPress"], parentIndex: 3),
        ])
        require(authorizedIncomingNodes(on: crossBanner, target: namedTarget).isEmpty, "identity cannot cross into another notification")
        let splitAudioMarker = node(value: "FaceTime Audio")
        let dedicatedIdentitySurface = AXSurface(
            pid: 10,
            process: "FaceTimeNotificationExtension",
            bundleID: "com.apple.FaceTime.FaceTimeNotificationExtension",
            nodes: [splitNamedCaller, splitAudioMarker]
        )
        let dedicatedAnswerSurface = AXSurface(
            pid: 11,
            process: "FaceTimeNotificationViewBridgeService",
            bundleID: "com.apple.facetime.NotificationViewBridgeService",
            nodes: [namedAnswer]
        )
        require(
            authorizedIncomingCandidates(
                in: AXSnapshot(surfaces: [dedicatedIdentitySurface, dedicatedAnswerSurface]),
                target: namedTarget
            ).count == 1,
            "split dedicated FaceTime notification roots must authorize one unique matched Answer action"
        )
        require(
            authorizedIncomingCandidates(
                in: AXSnapshot(surfaces: [dedicatedIdentitySurface, dedicatedAnswerSurface]),
                target: target
            ).isEmpty,
            "split display text must not authorize without the exact local contact mapping"
        )
        let duplicateDedicatedAnswer = AXSurface(
            pid: 11,
            process: "FaceTimeNotificationViewBridgeService",
            bundleID: "com.apple.facetime.NotificationViewBridgeService",
            nodes: [namedAnswer, namedAnswer]
        )
        require(
            authorizedIncomingCandidates(
                in: AXSnapshot(surfaces: [dedicatedIdentitySurface, duplicateDedicatedAnswer]),
                target: namedTarget
            ).isEmpty,
            "multiple Answer actions across dedicated FaceTime roots must fail closed"
        )

        for invalid in ["", " +15550101001", "+15550101001\n", "+١٥٥٥٠١٠١٠٠١", "+05550101001", "+1234567", "+1234567890123456", "not-a-phone"] {
            do {
                _ = try TargetIdentity(handle: invalid)
                require(false, "invalid E.164 identity must be rejected")
            } catch ArgumentError.invalidTarget {
            }
        }

        let exactCall = node(
            role: kAXButtonRole as String,
            title: "Call",
            description: "Click to Call",
            value: target.handle,
            help: "Untrusted Display Label",
            actions: [kAXPressAction as String]
        )
        let cardIdentity = node(value: "+1 (555) 010-1001", parentIndex: 0)
        let cardCall = node(
            role: kAXButtonRole as String,
            title: "Call",
            description: "Click to Call",
            actions: [kAXPressAction as String],
            parentIndex: 0
        )
        let unrelatedCall = node(
            role: kAXButtonRole as String,
            title: "Call",
            description: "Click to Call",
            actions: [kAXPressAction as String],
            parentIndex: 1
        )
        let wrongHandleCall = node(
            role: kAXButtonRole as String,
            title: "Call",
            description: "Click to Call",
            value: other.handle,
            help: "Untrusted Display Label",
            actions: [kAXPressAction as String]
        )

        require(
            outgoingCandidates(in: AXSnapshot(surfaces: [surface([exactCall])]), target: target).count == 1,
            "exact E.164 identity on the action must authorize"
        )
        require(
            outgoingCandidates(in: AXSnapshot(surfaces: [surface([cardIdentity, cardCall])]), target: target).count == 1,
            "exact identity and action on one card must authorize"
        )
        require(
            outgoingCandidates(in: AXSnapshot(surfaces: [surface([cardIdentity, unrelatedCall])]), target: target).isEmpty,
            "identity on one card must not authorize another card's action"
        )
        require(
            outgoingCandidates(in: AXSnapshot(surfaces: [surface([wrongHandleCall])]), target: target).isEmpty,
            "display text with a different E.164 identity must not authorize"
        )
        require(
            outgoingCandidates(in: AXSnapshot(surfaces: [surface([exactCall, exactCall])]), target: target).count == 2,
            "ambiguous exact actions must remain visible to the caller and fail closed"
        )

        let connected = node(
            title: "FaceTime Audio",
            description: target.handle,
            value: "Untrusted Display Label",
            help: "Connected"
        )
        let wrongConnected = node(
            title: "FaceTime Audio",
            description: other.handle,
            value: "Untrusted Display Label",
            help: "Connected"
        )
        require(state(of: surface([connected]), target: target).state == .connected, "exact E.164 identity must authorize connected state")
        require(state(of: surface([wrongConnected]), target: target).state == .unknown, "display text must not authorize state")
        let disconnected = node(title: "FaceTime Audio", description: target.handle, help: "Disconnected")
        require(state(of: surface([disconnected]), target: target).state == .ended, "Disconnected must not match Connected")
        let timedConnected = node(title: "FaceTime Audio", description: target.handle, help: "0:12")
        require(state(of: surface([timedConnected]), target: target).state == .connected, "a live timer must classify connected")
        let timedEnded = node(title: "FaceTime Audio", description: target.handle, help: "Call Ended 0:12")
        require(state(of: surface([timedEnded]), target: target).state == .ended, "a timed ended summary must not classify connected")

        require(identityDigitFixturePasses(), "identity digit fixtures must pass")
        require(faceTimeIncomingFixturePasses(), "incoming banner containment fixtures must pass")
        require(authorityLifecyclePasses(), "call authority lifecycle fixtures must pass")

        let hangup = hangupTarget(target)
        require(!hangup.ok && hangup.errorCode == "NO_AUTHORIZED_CALL", "hangup without live call authority must refuse")

        print("native authorization regressions passed")
    }

    // This fails if discovery reuses NSWorkspace's run-loop-dependent cache:
    // the daemon must discover an incoming-call helper born after its first scan.
    static func lateApplicationDiscovery() throws {
        let files = FileManager.default
        let directory = files.temporaryDirectory.appendingPathComponent("facetime-discovery-\(UUID().uuidString)")
        defer { try? files.removeItem(at: directory) }
        let contents = directory.appendingPathComponent("FaceTimeNotificationViewBridgeService.app/Contents")
        let macOS = contents.appendingPathComponent("MacOS")
        try files.createDirectory(at: macOS, withIntermediateDirectories: true)
        let binary = macOS.appendingPathComponent("FaceTimeNotificationViewBridgeService")
        try files.copyItem(at: URL(fileURLWithPath: CommandLine.arguments[0]), to: binary)
        let plist: [String: Any] = ["CFBundleExecutable": binary.lastPathComponent,
            "CFBundleIdentifier": "test.facetime.discovery", "CFBundleName": binary.lastPathComponent,
            "CFBundlePackageType": "APPL", "LSBackgroundOnly": true]
        try PropertyListSerialization.data(fromPropertyList: plist, format: .xml, options: 0)
            .write(to: contents.appendingPathComponent("Info.plist"))
        _ = scanAccessibility() // Prime the same cache the long-lived daemon uses.
        let child = Process()
        child.executableURL = binary
        let ready = directory.appendingPathComponent("ready")
        child.arguments = ["--discovery-child", ready.path]
        child.standardOutput = FileHandle.nullDevice
        child.standardError = FileHandle.nullDevice
        try child.run()
        defer { child.terminate(); child.waitUntilExit() }
        let deadline = Date().addingTimeInterval(8)
        while !files.fileExists(atPath: ready.path), child.isRunning, Date() < deadline {
            Thread.sleep(forTimeInterval: 0.05)
        }
        guard files.fileExists(atPath: ready.path) else { throw NSError(domain: "child setup failed", code: 1) }
        let found = scanAccessibility().surfaces.contains { $0.pid == child.processIdentifier }
        if !found { throw NSError(domain: "late helper missing from Accessibility discovery", code: 2) }
        print("late application discovery passed")
    }
}
