import type {
  SavedTestChecklistItems,
  StaffTestChecklistItemsChange,
} from '../types/staff-test-checklist-items';

export function savedChecklistItemsMatchChange(
  saved: SavedTestChecklistItems,
  change: StaffTestChecklistItemsChange,
): boolean {
  if (
    saved.hospital_id !== change.hospitalId ||
    saved.test_id !== change.testId ||
    saved.item_ids.length !== change.itemIds.length
  ) {
    return false;
  }

  const savedIds = new Set(saved.item_ids);

  return change.itemIds.every((id) => savedIds.has(id));
}
