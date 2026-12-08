import CoreAudio
import Foundation

func address(_ selector: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain)
}
func ids(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> [UInt32] {
    var property = address(selector, scope)
    var size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(object, &property, 0, nil, &size) == noErr else { return [] }
    var values = [UInt32](repeating: 0, count: Int(size) / 4)
    guard AudioObjectGetPropertyData(object, &property, 0, nil, &size, &values) == noErr else { return [] }
    return values
}
func text(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector) -> String {
    var property = address(selector)
    var value: Unmanaged<CFString>?
    var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
    guard AudioObjectGetPropertyData(object, &property, 0, nil, &size, &value) == noErr else { return "" }
    return value?.takeUnretainedValue() as String? ?? ""
}
for process in ids(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyProcessObjectList) {
    let bundle = text(process, kAudioProcessPropertyBundleID)
    let pid = ids(process, kAudioProcessPropertyPID).first ?? 0
    if !(bundle.localizedCaseInsensitiveContains("facetime") || bundle.contains("facetime-ai-agent") || bundle.contains("avconfer") || CommandLine.arguments.dropFirst().contains(String(pid))) { continue }
    let inputs = ids(process, kAudioProcessPropertyDevices, kAudioObjectPropertyScopeInput).map { text($0, kAudioObjectPropertyName) }
    let outputs = ids(process, kAudioProcessPropertyDevices, kAudioObjectPropertyScopeOutput).map { text($0, kAudioObjectPropertyName) }
    print("pid=\(pid) bundle=\(bundle) inputs=\(inputs) outputs=\(outputs) inputActive=\(ids(process, kAudioProcessPropertyIsRunningInput)) outputActive=\(ids(process, kAudioProcessPropertyIsRunningOutput))")
}
