import AppKit
import ApplicationServices
import Foundation

private let outgoingLabels = ["Call", "FaceTime Audio", "communication audio"]
private let incomingAudioLabels = ["Accept Audio Call"]
let answerLabels = ["Answer"]
let notificationAnswerLabels = answerLabels + incomingAudioLabels
private let dedicatedIncomingNotificationBundleIDs: Set<String> = [
    "com.apple.FaceTime.FaceTimeNotificationExtension",
    "com.apple.facetime.NotificationViewBridgeService",
]
let incomingNotificationBundleIDs = dedicatedIncomingNotificationBundleIDs.union([
    "com.apple.notificationcenterui",
])
private let dialingLabels = ["Dialing", "Dialing…", "Calling", "Calling…", "Connecting", "Connecting…"]
private let connectedLabels = ["Connected"]
private let endedLabels = ["Ended", "Call Ended", "Disconnected"]
private let durationExpression = try! NSRegularExpression(pattern: #"\b\d{1,3}:[0-5]\d\b"#)

func normalizedSemanticText(_ text: String) -> String {
    text
        // Apple's caller labels contain Unicode bidi wrappers. These are
        // presentation controls, not characters in the Contacts identity.
        .replacingOccurrences(of: "[\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069]", with: "", options: .regularExpression)
        .replacingOccurrences(of: "\u{00A0}", with: " ")
        .replacingOccurrences(of: "\u{202F}", with: " ")
        .split(whereSeparator: \.isWhitespace)
        .joined(separator: " ")
}

func semanticContains(_ text: String, _ expected: String) -> Bool {
    normalizedSemanticText(text).localizedCaseInsensitiveContains(normalizedSemanticText(expected))
}

private func normalizedDigits(_ text: String) -> String {
    String(text.filter(\.isNumber))
}

// Digits are compared after removing duration tokens: a live call card appends a
// running timer ("0:09", flight capture 2026-08-29T19-03-44) whose digits would
// contaminate the sequence. Comparison stays whole-string equality - a longer
// number that merely contains the handle must not authorize. Digits embedded in
// another identifier ("attacker+15550101001@example.invalid") are not a phone
// identity: any "@" or a digit adjacent to a letter disqualifies the text from
// phone-digit matching entirely.
private func strippedCallDigits(_ text: String) -> String? {
    guard !text.contains("@") else { return nil }
    let range = NSRange(text.startIndex..., in: text)
    let cleaned = durationExpression.stringByReplacingMatches(in: text, range: range, withTemplate: "")
    let characters = Array(cleaned)
    for (index, character) in characters.enumerated() where character.isNumber {
        if index > 0 && characters[index - 1].isLetter { return nil }
        if index + 1 < characters.count && characters[index + 1].isLetter { return nil }
    }
    return normalizedDigits(cleaned)
}

private func identifierExtending(_ character: Character) -> Bool {
    character.isLetter || character.isNumber || ".-_+@".contains(character)
}

// The E.164 value must appear as a whole token. Adjacent identifier characters
// mean the text embeds the digits in another identity and cannot authorize.
private func containsE164Token(_ text: String, _ e164: String) -> Bool {
    let haystack = Array(normalizedSemanticText(text))
    let needle = Array(e164)
    guard haystack.count >= needle.count else { return false }
    for start in 0...(haystack.count - needle.count) {
        guard Array(haystack[start..<(start + needle.count)]) == needle else { continue }
        let beforeOk = start == 0 || !identifierExtending(haystack[start - 1])
        let end = start + needle.count
        let afterOk = end == haystack.count || !identifierExtending(haystack[end])
        if beforeOk && afterOk { return true }
    }
    return false
}

func identifiesTarget(_ text: String, target: TargetIdentity?) -> Bool {
    guard let target else { return false }
    if containsE164Token(text, target.handle) { return true }
    guard let digits = strippedCallDigits(text), !digits.isEmpty else { return false }
    return digits == target.digits
}

func identifiesIncomingCaller(_ text: String, target: TargetIdentity?) -> Bool {
    if identifiesTarget(text, target: target) { return true }
    guard let displayName = target?.contactDisplayName else { return false }
    let normalizedText = normalizedSemanticText(text)
    let normalizedName = normalizedSemanticText(displayName)
    if normalizedText.compare(normalizedName, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame {
        return true
    }
    guard let comma = normalizedText.firstIndex(of: ",") else { return false }
    let cardIdentity = String(normalizedText[..<comma])
    return cardIdentity.compare(normalizedName, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame
}

private func equalsAny(_ text: String, _ expected: [String]) -> Bool {
    expected.contains {
        normalizedSemanticText(text).compare(
            normalizedSemanticText($0),
            options: [.caseInsensitive, .diacriticInsensitive]
        ) == .orderedSame
    }
}

private func containsAny(_ text: String, _ expected: [String]) -> Bool {
    expected.contains { semanticContains(text, $0) }
}

private func timerValue(_ text: String) -> String? {
    let range = NSRange(text.startIndex..., in: text)
    guard let match = durationExpression.firstMatch(in: text, range: range),
          let swiftRange = Range(match.range, in: text) else { return nil }
    return String(text[swiftRange])
}

func surfaceAuthorized(_ surface: AXSurface, target: TargetIdentity?) -> Bool {
    surface.nodes.contains { node in node.texts.contains { identifiesTarget($0, target: target) } }
}

func semanticAction(_ node: AXNode, labels: [String]) -> Bool {
    node.role == (kAXButtonRole as String)
        && node.enabled
        && node.actions.contains(kAXPressAction as String)
        && node.texts.contains { equalsAny($0, labels) }
}

func isIncomingAudioAction(_ node: AXNode) -> Bool {
    semanticAction(node, labels: incomingAudioLabels)
}

private func isLiveIncomingNotificationText(_ text: String) -> Bool {
    semanticContains(text, "FaceTime Audio")
        && timerValue(text) == nil
        && !semanticContains(text, "Click to Call")
        && !semanticContains(text, "left")
        && !semanticContains(text, "ended")
        && !semanticContains(text, "missed")
}

private func dedicatedIncomingIdentityNodes(on surfaces: [AXSurface], target: TargetIdentity) -> [(AXSurface, AXNode)] {
    surfaces.flatMap { surface in
        surface.nodes.compactMap { node in
            node.texts.contains(where: { identifiesIncomingCaller($0, target: target) }) ? (surface, node) : nil
        }
    }
}

private func dedicatedIncomingAudioNodes(on surfaces: [AXSurface]) -> [(AXSurface, AXNode)] {
    surfaces.flatMap { surface in
        surface.nodes.compactMap { node in
            node.role != "AXImage" && node.texts.contains(where: isLiveIncomingNotificationText) ? (surface, node) : nil
        }
    }
}

private func dedicatedIncomingAnswerCandidates(on surfaces: [AXSurface]) -> [ActionCandidate] {
    surfaces.flatMap { surface in
        surface.nodes.compactMap { node in
            semanticAction(node, labels: notificationAnswerLabels)
                ? ActionCandidate(surface: surface, node: node)
                : nil
        }
    }
}

func authorizedIncomingNodes(on surface: AXSurface, target: TargetIdentity?) -> [AXNode] {
    guard let target else { return [] }
    if surface.bundleID == "com.apple.FaceTime" {
        let authorizedCards = Set(surface.nodes.compactMap { node -> Int? in
            guard node.texts.contains(where: { identifiesIncomingCaller($0, target: target) }) else { return nil }
            return node.parentIndex
        })
        guard authorizedCards.count == 1, let card = authorizedCards.first else { return [] }
        return surface.nodes.filter { isIncomingAudioAction($0) && $0.parentIndex == card }
    }
    guard incomingNotificationBundleIDs.contains(surface.bundleID) else { return [] }
    let answerNodes = surface.nodes.filter { semanticAction($0, labels: notificationAnswerLabels) }
    if surface.bundleID == "com.apple.notificationcenterui" {
        // The actual macOS banner is an explicit FACETIME_NOTIFICATION group.
        // Bind identity and Answer to that group even if intermediate stacks
        // put them at different depths. Never climb into a different banner.
        func bannerAncestor(of index: Int) -> Int? {
            var cursor: Int? = index
            var visited = Set<Int>()
            while let current = cursor, surface.nodes.indices.contains(current), visited.insert(current).inserted {
                let node = surface.nodes[current]
                if node.texts.contains("FACETIME_NOTIFICATION") { return current }
                cursor = node.parentIndex
            }
            return nil
        }
        let banners = surface.nodes.indices.filter { surface.nodes[$0].texts.contains("FACETIME_NOTIFICATION") }
        if !banners.isEmpty {
            let candidates = banners.flatMap { banner -> [AXNode] in
                let card = surface.nodes.indices.filter { bannerAncestor(of: $0) == banner }.map { surface.nodes[$0] }
                let identities = card.filter { $0.texts.contains { identifiesIncomingCaller($0, target: target) } }
                let answers = card.filter { semanticAction($0, labels: notificationAnswerLabels) }
                guard !identities.isEmpty,
                      card.contains(where: { $0.role != "AXImage" && $0.texts.contains(where: isLiveIncomingNotificationText) }),
                      !card.contains(where: { $0.texts.contains { containsAny($0, ["Missed FaceTime", "Call Ended", "Click to Call"]) } }),
                      answers.count == 1 else { return [] }
                return answers
            }
            return candidates.count == 1 ? candidates : []
        }
    }
    // The two dedicated Apple notification services host one incoming FaceTime
    // card per process. Their accessibility hierarchy changed in macOS 15.6:
    // the caller label and Answer control no longer share an immediate parent.
    // Requiring exactly one verified identity and exactly one Answer action on
    // that dedicated surface preserves fail-closed behavior without depending
    // on the private view nesting. Notification Center can contain unrelated
    // cards, so it retains the stricter shared-parent requirement.
    if dedicatedIncomingNotificationBundleIDs.contains(surface.bundleID) {
        let surfaces = [surface]
        guard dedicatedIncomingIdentityNodes(on: surfaces, target: target).count == 1,
              dedicatedIncomingAudioNodes(on: surfaces).count == 1,
              answerNodes.count == 1 else { return [] }
        return answerNodes
    }
    // Notification Center now exposes the caller label, "FaceTime Audio", and
    // Answer as separate siblings on macOS 15.6. Authorize only when all three
    // signals are unique and share the same non-nil card parent. This keeps the
    // action bound to the verified caller while supporting the split layout.
    let identityNodes = surface.nodes.filter { node in
        node.texts.contains { identifiesIncomingCaller($0, target: target) }
    }
    let audioNodes = surface.nodes.filter { node in
        node.role != "AXImage" && node.texts.contains(where: isLiveIncomingNotificationText)
    }
    guard identityNodes.count == 1,
          audioNodes.count == 1,
          answerNodes.count == 1,
          let cardParent = identityNodes.first?.parentIndex,
          audioNodes.first?.parentIndex == cardParent,
          answerNodes.first?.parentIndex == cardParent else { return [] }
    return answerNodes
}

// On macOS 15.6 the dedicated extension and its view-bridge service may split
// caller identity, media type, and the Answer button across their two AX roots.
// Treat the pair as one private Apple call surface only when every required
// signal is unique. Any duplicate identity, audio marker, or action fails closed.
func authorizedIncomingCandidates(in snapshot: AXSnapshot, target: TargetIdentity?) -> [ActionCandidate] {
    guard let target else { return [] }
    let regular = snapshot.surfaces
        .filter { !dedicatedIncomingNotificationBundleIDs.contains($0.bundleID) }
        .flatMap { surface in
            authorizedIncomingNodes(on: surface, target: target).map {
                ActionCandidate(surface: surface, node: $0)
            }
        }
    let dedicated = snapshot.surfaces.filter { dedicatedIncomingNotificationBundleIDs.contains($0.bundleID) }
    guard !dedicated.isEmpty else { return regular }
    let answers = dedicatedIncomingAnswerCandidates(on: dedicated)
    guard dedicatedIncomingIdentityNodes(on: dedicated, target: target).count == 1,
          dedicatedIncomingAudioNodes(on: dedicated).count == 1,
          answers.count == 1 else { return regular }
    return regular + answers
}

func state(of surface: AXSurface, target: TargetIdentity?) -> StateEvidence {
    let texts = surface.nodes.flatMap(\.texts)
    let authorized = surfaceAuthorized(surface, target: target)
    let hasFaceTime = texts.contains { semanticContains($0, "FaceTime") }
    let hasFaceTimeAudio = texts.contains { semanticContains($0, "FaceTime Audio") }
    let duration = texts.compactMap(timerValue).first
    let authorizedLeft = incomingNotificationBundleIDs.contains(surface.bundleID)
        && authorized
        && hasFaceTime
        && texts.contains { semanticContains($0, "left") }
    let ringing = !authorizedIncomingNodes(on: surface, target: target).isEmpty
    let prompt = surface.bundleID == "com.apple.notificationcenterui"
        && authorized
        && texts.contains { semanticContains($0, "Click to Call") }
        && surface.nodes.contains { semanticAction($0, labels: outgoingLabels) }
    // A visible ended label wins over a timer: "Call Ended 0:12" summarizes a
    // finished call, and misreading it as connected re-grants dead-call authority.
    let hasEndedLabel = texts.contains { containsAny($0, endedLabels) }
    if authorized && hasFaceTimeAudio && duration != nil && !hasEndedLabel {
        return StateEvidence(state: .connected, duration: duration, surface: surface, authorized: true)
    }
    if authorizedLeft { return StateEvidence(state: .ended, duration: nil, surface: surface, authorized: true) }
    if ringing { return StateEvidence(state: .ringing, duration: nil, surface: surface, authorized: true) }
    if prompt { return StateEvidence(state: .prompt, duration: nil, surface: surface, authorized: true) }
    // Observed live 2026-08-29 18:04 (flight-correlated): the banner card vanishes
    // within 67ms of the authorized Answer press. The persistent in-call evidence is
    // the com.apple.mobilephone process surface, which exists only while a call is
    // active and exposes a "communication audio" AXButton. This surface carries no
    // caller identity, so it is reported unauthorized; Actions.swift upgrades it
    // only while the pid-bound in-process call-authority token from an
    // identity-verified press is live.
    // macOS 15 captures expose the same live control in com.apple.FaceTime.
    // Neither surface grants authority; only the prior verified Answer/Call
    // token in Actions.swift may authorize the connected session.
    if ["com.apple.mobilephone", "com.apple.FaceTime"].contains(surface.bundleID)
        && surface.nodes.filter({ semanticAction($0, labels: ["communication audio"]) }).count == 1 {
        return StateEvidence(state: .connected, duration: duration, surface: surface, authorized: false)
    }
    // "Disconnected" semantically contains "Connected": any ended label on the
    // surface wins over the connected substring rule.
    if authorized && hasFaceTimeAudio && !hasEndedLabel && texts.contains(where: { containsAny($0, connectedLabels) }) {
        return StateEvidence(state: .connected, duration: duration, surface: surface, authorized: true)
    }
    if authorized && hasFaceTimeAudio && texts.contains(where: { containsAny($0, dialingLabels) }) {
        return StateEvidence(state: .dialing, duration: nil, surface: surface, authorized: true)
    }
    if authorized && texts.contains(where: { containsAny($0, endedLabels) }) {
        return StateEvidence(state: .ended, duration: duration, surface: surface, authorized: true)
    }
    return StateEvidence(state: .unknown, duration: nil, surface: nil, authorized: false)
}

func state(of snapshot: AXSnapshot, target: TargetIdentity?) -> StateEvidence {
    // FaceTime exposes its audio control even before the Answer banner is
    // pressed. That identity-less signal cannot hide a still-pending call.
    let pendingAnswer = snapshot.surfaces.contains { surface in
        (incomingNotificationBundleIDs.contains(surface.bundleID) || surface.bundleID == "com.apple.FaceTime")
            && surface.nodes.contains { semanticAction($0, labels: notificationAnswerLabels) }
    }
    for priority in [CallState.connected, .dialing, .ringing, .prompt, .ended] {
        if priority == .ringing,
           let candidate = authorizedIncomingCandidates(in: snapshot, target: target).first {
            return StateEvidence(state: .ringing, duration: nil, surface: candidate.surface, authorized: true)
        }
        if let match = snapshot.surfaces.lazy.map({ state(of: $0, target: target) }).first(where: {
            $0.state == priority && !(priority == .connected && !$0.authorized && pendingAnswer)
        }) {
            return match
        }
    }
    return StateEvidence(
        state: snapshot.surfaces.isEmpty ? .unknown : .idle,
        duration: nil,
        surface: nil,
        authorized: false
    )
}

func outgoingCandidates(in snapshot: AXSnapshot, target: TargetIdentity) -> [ActionCandidate] {
    snapshot.surfaces.flatMap { surface -> [ActionCandidate] in
        guard surface.bundleID == "com.apple.notificationcenterui",
              state(of: surface, target: target).state == .prompt else { return [] }
        // ADR-0015 prohibits surface-wide authorization: the pressed action must
        // itself carry the authorized E.164 identity, or share its card
        // container (parentIndex) with a node that does.
        let cardParents = Set(surface.nodes.compactMap { node -> Int? in
            guard node.texts.contains(where: { identifiesTarget($0, target: target) }) else { return nil }
            return node.parentIndex
        })
        return surface.nodes
            .filter { node in
                semanticAction(node, labels: outgoingLabels)
                    && (node.texts.contains { identifiesTarget($0, target: target) }
                        || node.parentIndex.map(cardParents.contains) == true)
            }
            .map { ActionCandidate(surface: surface, node: $0) }
    }
}
func identityDigitFixturePasses() -> Bool {
    let target = try! TargetIdentity(handle: "+15550101001")
    // Live call card: bidi isolates, formatted number, appended duration timer
    // (shape from flight capture 2026-08-29T19-03-44).
    guard identifiesTarget("\u{202A}+1 (555) 010-1001\u{202C}, FaceTime Audio - , 0:09", target: target),
          identifiesTarget("+1 (555) 010-1001, FaceTime Audio", target: target) else { return false }
    // A national suffix or longer number must not authorize, nor may timer
    // digits complete a partial number.
    guard !identifiesTarget("(555) 010-1001", target: target),
          !identifiesTarget("+91 555 010 10011, FaceTime Audio", target: target),
          !identifiesTarget("+1 (555) 010-100, FaceTime Audio - , 1:00", target: target),
          !identifiesTarget("Untrusted Display Label, FaceTime Audio - , 0:09", target: target) else { return false }
    return true
}

func faceTimeIncomingFixturePasses() -> Bool {
    let element = AXUIElementCreateApplication(0)
    let target = try! TargetIdentity(handle: "+15550101001")
    let other = try! TargetIdentity(handle: "+15550101002")
    let action = AXNode(
        element: element,
        role: kAXButtonRole as String,
        identifier: "accept-audio",
        title: "Accept Audio Call",
        description: "",
        value: "",
        help: "",
        enabled: true,
        actions: [kAXPressAction as String],
        parentIndex: 0
    )
    let strayAction = AXNode(
        element: element,
        role: kAXButtonRole as String,
        identifier: "accept-audio",
        title: "Accept Audio Call",
        description: "",
        value: "",
        help: "",
        enabled: true,
        actions: [kAXPressAction as String],
        parentIndex: 1
    )
    let caller = AXNode(
        element: element,
        role: kAXStaticTextRole as String,
        identifier: "caller",
        title: "Untrusted Display Label",
        description: "FaceTime Audio",
        value: "+1 (555) 010-1001",
        help: "",
        enabled: true,
        actions: [],
        parentIndex: 0
    )
    let surface = AXSurface(pid: 0, process: "FaceTime", bundleID: "com.apple.FaceTime", nodes: [action, caller])
    let splitSurface = AXSurface(pid: 0, process: "FaceTime", bundleID: "com.apple.FaceTime", nodes: [strayAction, caller])
    let phoneSurface = AXSurface(pid: 0, process: "Phone", bundleID: "com.apple.mobilephone", nodes: [action, caller])
    let bannerCard = AXNode(
        element: element,
        role: "AXGenericElement",
        identifier: "",
        title: "",
        description: "\u{2066}+1 (555) 010-1001\u{2069}, FaceTime Audio",
        value: "",
        help: "",
        enabled: true,
        actions: [kAXPressAction as String],
        parentIndex: 0
    )
    let answerButton = AXNode(
        element: element,
        role: kAXButtonRole as String,
        identifier: "",
        title: "",
        description: "Answer",
        value: "",
        help: "",
        enabled: true,
        actions: [kAXPressAction as String],
        parentIndex: 0
    )
    let strayAnswerButton = AXNode(
        element: element,
        role: kAXButtonRole as String,
        identifier: "",
        title: "",
        description: "Answer",
        value: "",
        help: "",
        enabled: true,
        actions: [kAXPressAction as String],
        parentIndex: 1
    )
    let banner = AXSurface(
        pid: 0,
        process: "Notification Center",
        bundleID: "com.apple.notificationcenterui",
        nodes: [bannerCard, answerButton]
    )
    let ambiguousBanner = AXSurface(
        pid: 0,
        process: "Notification Center",
        bundleID: "com.apple.notificationcenterui",
        nodes: [bannerCard, bannerCard, answerButton]
    )
    let splitBanner = AXSurface(
        pid: 0,
        process: "Notification Center",
        bundleID: "com.apple.notificationcenterui",
        nodes: [bannerCard, strayAnswerButton]
    )
    let notificationExtension = AXSurface(
        pid: 0,
        process: "FaceTimeNotificationExtension",
        bundleID: "com.apple.FaceTime.FaceTimeNotificationExtension",
        nodes: [bannerCard, strayAnswerButton]
    )
    let notificationViewBridge = AXSurface(
        pid: 0,
        process: "FaceTimeNotificationViewBridgeService",
        bundleID: "com.apple.facetime.NotificationViewBridgeService",
        nodes: [bannerCard, action]
    )
    let ambiguousNotificationExtension = AXSurface(
        pid: 0,
        process: "FaceTimeNotificationExtension",
        bundleID: "com.apple.FaceTime.FaceTimeNotificationExtension",
        nodes: [bannerCard, answerButton, strayAnswerButton]
    )
    let splitIdentity = AXNode(
        element: element,
        role: kAXStaticTextRole as String,
        identifier: "",
        title: "",
        description: "+1 (555) 010-1001",
        value: "",
        help: "",
        enabled: true,
        actions: [],
        parentIndex: 0
    )
    let splitAudio = AXNode(
        element: element,
        role: kAXStaticTextRole as String,
        identifier: "",
        title: "FaceTime Audio",
        description: "",
        value: "",
        help: "",
        enabled: true,
        actions: [],
        parentIndex: 0
    )
    let splitIdentityExtension = AXSurface(
        pid: 0,
        process: "FaceTimeNotificationExtension",
        bundleID: "com.apple.FaceTime.FaceTimeNotificationExtension",
        nodes: [splitIdentity, splitAudio]
    )
    let splitAnswerBridge = AXSurface(
        pid: 1,
        process: "FaceTimeNotificationViewBridgeService",
        bundleID: "com.apple.facetime.NotificationViewBridgeService",
        nodes: [answerButton]
    )
    let splitDedicatedSnapshot = AXSnapshot(surfaces: [splitIdentityExtension, splitAnswerBridge])
    let ambiguousDedicatedSnapshot = AXSnapshot(surfaces: [
        splitIdentityExtension,
        AXSurface(
            pid: 1,
            process: "FaceTimeNotificationViewBridgeService",
            bundleID: "com.apple.facetime.NotificationViewBridgeService",
            nodes: [answerButton, strayAnswerButton]
        ),
    ])
    return authorizedIncomingNodes(on: surface, target: target).count == 1
        && state(of: surface, target: target).state == .ringing
        && authorizedIncomingNodes(on: splitSurface, target: target).isEmpty
        && authorizedIncomingNodes(on: phoneSurface, target: target).isEmpty
        && authorizedIncomingNodes(on: surface, target: other).isEmpty
        && authorizedIncomingNodes(on: banner, target: target).count == 1
        && authorizedIncomingNodes(on: banner, target: target).first?.texts.contains("Answer") == true
        && state(of: banner, target: target).state == .ringing
        && authorizedIncomingNodes(on: banner, target: other).isEmpty
        && authorizedIncomingNodes(on: ambiguousBanner, target: target).isEmpty
        && authorizedIncomingNodes(on: splitBanner, target: target).isEmpty
        && authorizedIncomingNodes(on: notificationExtension, target: target).count == 1
        && state(of: notificationExtension, target: target).state == .ringing
        && authorizedIncomingNodes(on: notificationExtension, target: other).isEmpty
        && authorizedIncomingNodes(on: notificationViewBridge, target: target).count == 1
        && state(of: notificationViewBridge, target: target).state == .ringing
        && authorizedIncomingNodes(on: ambiguousNotificationExtension, target: target).isEmpty
        && authorizedIncomingCandidates(in: splitDedicatedSnapshot, target: target).count == 1
        && state(of: splitDedicatedSnapshot, target: target).state == .ringing
        && authorizedIncomingCandidates(in: splitDedicatedSnapshot, target: other).isEmpty
        && authorizedIncomingCandidates(in: ambiguousDedicatedSnapshot, target: target).isEmpty
}
