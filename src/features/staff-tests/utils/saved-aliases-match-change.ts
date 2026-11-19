import type { SavedTestAliases, StaffTestAliasesChange } from '../types/staff-test-aliases';

export function savedAliasesMatchChange(
  saved: SavedTestAliases,
  change: StaffTestAliasesChange,
): boolean {
  if (
    saved.hospital_id !== change.hospitalId ||
    saved.test_id !== change.testId ||
    saved.aliases.length !== change.aliases.length
  ) {
    return false;
  }

  const savedNames = new Set(saved.aliases.map((item) => `${item.language}\n${item.alias}`));

  return change.aliases.every((item) => savedNames.has(`${item.language}\n${item.alias}`));
}
