import type { PlanChecklistSource } from './plan-checklist.schema';

type ChecklistItem = NonNullable<PlanChecklistSource['checklist_links'][number]['item']>;

export type CombinedChecklistItem = Readonly<{
  item: ChecklistItem;
  testIds: readonly string[];
}>;

export type CombinedPlanChecklist = Readonly<{
  items: readonly CombinedChecklistItem[];
  incompleteTestIds: readonly string[];
}>;

function hasName(item: ChecklistItem) {
  return Boolean(item.name_bn?.trim() || item.name_en?.trim());
}

function sameContent(first: ChecklistItem, second: ChecklistItem) {
  return (
    first.name_bn === second.name_bn &&
    first.name_en === second.name_en &&
    first.description_bn === second.description_bn &&
    first.description_en === second.description_en
  );
}

export function combinePlanChecklist(
  sources: readonly PlanChecklistSource[],
): CombinedPlanChecklist {
  const items = new Map<string, { item: ChecklistItem; testIds: Set<string> }>();
  const incompleteTestIds = new Set<string>();
  const conflictingItemIds = new Set<string>();

  for (const source of sources) {
    if (source.checklist_links.length === 0) {
      incompleteTestIds.add(source.test_id);
    }

    for (const link of source.checklist_links) {
      const item = link.item;

      if (item === null || !hasName(item)) {
        incompleteTestIds.add(source.test_id);
        continue;
      }

      const existing = items.get(item.item_id);

      if (existing) {
        existing.testIds.add(source.test_id);

        if (!sameContent(existing.item, item)) {
          conflictingItemIds.add(item.item_id);
        }
      } else {
        items.set(item.item_id, {
          item,
          testIds: new Set([source.test_id]),
        });
      }
    }
  }

  for (const itemId of conflictingItemIds) {
    const conflictingItem = items.get(itemId);

    if (conflictingItem) {
      for (const testId of conflictingItem.testIds) {
        incompleteTestIds.add(testId);
      }

      items.delete(itemId);
    }
  }

  return {
    items: Array.from(items.values(), ({ item, testIds }) => ({
      item,
      testIds: Array.from(testIds),
    })),
    incompleteTestIds: Array.from(incompleteTestIds),
  };
}
