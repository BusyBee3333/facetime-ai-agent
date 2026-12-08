import Foundation
import SQLite3

private let sqliteTransient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

private struct ContactRow: Hashable {
  let owner: Int64
  let displayName: String
}

private let contactCacheLock = NSLock()
nonisolated(unsafe) private var contactNameCache: [String: String] = [:]
nonisolated(unsafe) private var unresolvedContactHandles = Set<String>()

private func contactDigits(_ value: String) -> String {
  String(value.filter(\.isNumber))
}

private func contactDisplayName(first: String, last: String) -> String {
  [first, last]
    .map { normalizedSemanticText($0) }
    .filter { !$0.isEmpty }
    .joined(separator: " ")
}

private func stringColumn(_ statement: OpaquePointer, _ index: Int32) -> String {
  guard let value = sqlite3_column_text(statement, index) else { return "" }
  return String(cString: value)
}

/// Resolves one exact E.164 authority to one unique local Contacts display name.
/// The phone number remains the sole injected authority. A missing, unreadable,
/// duplicated, or ambiguous contact mapping returns nil and keeps number-only
/// matching. The database is opened read-only and never mutated.
func uniqueContactDisplayName(for target: TargetIdentity) -> String? {
  contactCacheLock.lock()
  if let cached = contactNameCache[target.handle] {
    contactCacheLock.unlock()
    return cached
  }
  if unresolvedContactHandles.contains(target.handle) {
    contactCacheLock.unlock()
    return nil
  }
  contactCacheLock.unlock()

  let resolved = resolveUniqueContactDisplayName(for: target)
  contactCacheLock.lock()
  if let resolved {
    contactNameCache[target.handle] = resolved
  } else {
    unresolvedContactHandles.insert(target.handle)
  }
  contactCacheLock.unlock()
  return resolved
}

private func resolveUniqueContactDisplayName(for target: TargetIdentity) -> String? {
  let path = FileManager.default.homeDirectoryForCurrentUser
    .appendingPathComponent("Library/Application Support/AddressBook/AddressBook-v22.abcddb")
    .path
  var database: OpaquePointer?
  guard sqlite3_open_v2(path, &database, SQLITE_OPEN_READONLY | SQLITE_OPEN_FULLMUTEX, nil) == SQLITE_OK,
        let database else {
    if database != nil { sqlite3_close(database) }
    return nil
  }
  defer { sqlite3_close(database) }

  let phoneSQL = """
    SELECT r.Z_PK, COALESCE(r.ZFIRSTNAME, ''), COALESCE(r.ZLASTNAME, ''), COALESCE(p.ZFULLNUMBER, '')
    FROM ZABCDPHONENUMBER p
    JOIN ZABCDRECORD r ON r.Z_PK = p.ZOWNER
    WHERE p.ZLASTFOURDIGITS = ?
    """
  var phoneStatement: OpaquePointer?
  guard sqlite3_prepare_v2(database, phoneSQL, -1, &phoneStatement, nil) == SQLITE_OK,
        let phoneStatement else { return nil }
  defer { sqlite3_finalize(phoneStatement) }
  let lastFour = String(target.digits.suffix(4))
  sqlite3_bind_text(phoneStatement, 1, lastFour, -1, sqliteTransient)

  var matches = Set<ContactRow>()
  while sqlite3_step(phoneStatement) == SQLITE_ROW {
    let number = stringColumn(phoneStatement, 3)
    guard contactDigits(number) == target.digits else { continue }
    let displayName = contactDisplayName(
      first: stringColumn(phoneStatement, 1),
      last: stringColumn(phoneStatement, 2)
    )
    guard !displayName.isEmpty else { continue }
    matches.insert(ContactRow(owner: sqlite3_column_int64(phoneStatement, 0), displayName: displayName))
  }
  guard matches.count == 1, let match = matches.first else { return nil }

  // A display name is usable only when exactly one local contact owns it. This
  // prevents a second contact with the same visible label from inheriting the
  // authorized number's Answer action.
  let namesSQL = "SELECT Z_PK, COALESCE(ZFIRSTNAME, ''), COALESCE(ZLASTNAME, '') FROM ZABCDRECORD"
  var namesStatement: OpaquePointer?
  guard sqlite3_prepare_v2(database, namesSQL, -1, &namesStatement, nil) == SQLITE_OK,
        let namesStatement else { return nil }
  defer { sqlite3_finalize(namesStatement) }
  var owners = Set<Int64>()
  while sqlite3_step(namesStatement) == SQLITE_ROW {
    let candidate = contactDisplayName(
      first: stringColumn(namesStatement, 1),
      last: stringColumn(namesStatement, 2)
    )
    if normalizedSemanticText(candidate).caseInsensitiveCompare(match.displayName) == .orderedSame {
      owners.insert(sqlite3_column_int64(namesStatement, 0))
    }
  }
  guard owners == Set([match.owner]) else { return nil }
  return match.displayName
}
