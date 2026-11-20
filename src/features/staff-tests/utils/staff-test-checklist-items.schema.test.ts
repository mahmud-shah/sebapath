import { describe, expect, it } from 'vitest';

import {
  savedTestChecklistItemsSchema,
  staffTestChecklistItemsChangeSchema,
  staffTestChecklistItemsQuerySchema,
  staffTestChecklistItemsResponseSchema,
  testChecklistItemLimits,
} from './staff-test-checklist-items.schema';

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';
const cardId = '60000000-0000-4000-8000-000000000001';
const slipId = '60000000-0000-4000-8000-000000000002';

const item = {
  item_id: cardId,
  slug: 'national-id-card',
  name_bn: 'জাতীয় পরিচয়পত্র',
  name_en: 'National ID card',
  is_active: true,
  linked: true,
};

const listing = {
  user_id: userId,
  hospital_id: hospitalId,
  test_id: testId,
  items: [item, { ...item, item_id: slipId, slug: 'payment-slip', linked: false }],
};

const change = {
  hospitalId,
  testId,
  expectedItemIds: [cardId],
  itemIds: [cardId, slipId],
};

function itemIds(count: number) {
  return Array.from(
    { length: count },
    (_, index) => `70000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  );
}

describe('staff test checklist item query validation', () => {
  it('normalizes the hospital and test IDs', () => {
    expect(
      staffTestChecklistItemsQuerySchema.parse({
        hospitalId: hospitalId.toUpperCase(),
        testId: testId.toUpperCase(),
      }),
    ).toEqual({ hospitalId, testId });
  });

  it.each([{ hospitalId, testId: 'invalid' }, { hospitalId }, { hospitalId, testId, extra: true }])(
    'rejects an invalid query: %j',
    (input) => {
      expect(staffTestChecklistItemsQuerySchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('staff test checklist item listing validation', () => {
  it('accepts every hospital item with its link state', () => {
    expect(staffTestChecklistItemsResponseSchema.parse(listing)).toEqual(listing);
  });

  it('accepts a hospital without items', () => {
    expect(staffTestChecklistItemsResponseSchema.parse({ ...listing, items: [] })).toEqual({
      ...listing,
      items: [],
    });
  });

  it('normalizes returned UUIDs', () => {
    const result = staffTestChecklistItemsResponseSchema.parse({
      ...listing,
      items: [{ ...item, item_id: cardId.toUpperCase() }],
    });

    expect(result.items[0]?.item_id).toBe(cardId);
  });

  it('rejects a repeated item ID', () => {
    expect(
      staffTestChecklistItemsResponseSchema.safeParse({
        ...listing,
        items: [item, { ...item, item_id: cardId.toUpperCase(), linked: false }],
      }).success,
    ).toBe(false);
  });

  it('accepts up to the link limit and rejects more linked items', () => {
    const linked = (count: number) =>
      itemIds(count).map((id, index) => ({ ...item, item_id: id, slug: `item-${index}` }));

    expect(
      staffTestChecklistItemsResponseSchema.safeParse({
        ...listing,
        items: [...linked(testChecklistItemLimits.maxLinkedItems), { ...item, linked: false }],
      }).success,
    ).toBe(true);
    expect(
      staffTestChecklistItemsResponseSchema.safeParse({
        ...listing,
        items: linked(testChecklistItemLimits.maxLinkedItems + 1),
      }).success,
    ).toBe(false);
  });

  it.each([
    { ...item, linked: 'true' },
    { ...item, is_active: 1 },
    { ...item, name_bn: '' },
    { ...item, slug: '' },
    { ...item, item_id: 'invalid' },
    { ...item, revision: 0 },
  ])('rejects an invalid item: %j', (invalid) => {
    expect(
      staffTestChecklistItemsResponseSchema.safeParse({ ...listing, items: [invalid] }).success,
    ).toBe(false);
  });

  it.each(['user_id', 'hospital_id', 'test_id', 'items'] as const)(
    'requires the %s field',
    (field) => {
      const input: Record<string, unknown> = { ...listing };
      delete input[field];

      expect(staffTestChecklistItemsResponseSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('saved test checklist item validation', () => {
  const saved = { hospital_id: hospitalId, test_id: testId, item_ids: [cardId, slipId] };

  it('accepts and normalizes the saved item IDs', () => {
    expect(
      savedTestChecklistItemsSchema.parse({ ...saved, item_ids: [cardId.toUpperCase(), slipId] }),
    ).toEqual(saved);
  });

  it.each([
    { ...saved, item_ids: [cardId, cardId] },
    { ...saved, item_ids: ['invalid'] },
    { ...saved, item_ids: itemIds(testChecklistItemLimits.maxLinkedItems + 1) },
    { ...saved, user_id: userId },
    { hospital_id: hospitalId, test_id: testId },
  ])('rejects invalid saved data: %j', (input) => {
    expect(savedTestChecklistItemsSchema.safeParse(input).success).toBe(false);
  });
});

describe('staff test checklist item change validation', () => {
  it('accepts the loaded and new item IDs', () => {
    expect(staffTestChecklistItemsChangeSchema.parse(change)).toEqual(change);
  });

  it('accepts empty lists', () => {
    const input = { ...change, expectedItemIds: [], itemIds: [] };

    expect(staffTestChecklistItemsChangeSchema.parse(input)).toEqual(input);
  });

  it('accepts the maximum number of items in both lists', () => {
    const ids = itemIds(testChecklistItemLimits.maxLinkedItems);

    expect(
      staffTestChecklistItemsChangeSchema.safeParse({
        ...change,
        expectedItemIds: ids,
        itemIds: ids,
      }).success,
    ).toBe(true);
  });

  it('normalizes every UUID', () => {
    expect(
      staffTestChecklistItemsChangeSchema.parse({
        hospitalId: hospitalId.toUpperCase(),
        testId: testId.toUpperCase(),
        expectedItemIds: [cardId.toUpperCase()],
        itemIds: [cardId.toUpperCase(), slipId],
      }),
    ).toEqual(change);
  });

  it.each(['expectedItemIds', 'itemIds'] as const)('validates the %s list', (field) => {
    for (const value of [
      [cardId, cardId.toUpperCase()],
      ['invalid'],
      [null],
      itemIds(testChecklistItemLimits.maxLinkedItems + 1),
      undefined,
      cardId,
    ]) {
      expect(
        staffTestChecklistItemsChangeSchema.safeParse({ ...change, [field]: value }).success,
      ).toBe(false);
    }
  });

  it('reports a repeated ID at its position', () => {
    const result = staffTestChecklistItemsChangeSchema.safeParse({
      ...change,
      itemIds: [cardId, slipId, cardId],
    });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['itemIds', 2]]);
  });

  it.each([
    { ...change, hospitalId: 'invalid' },
    { ...change, testId: undefined },
    { ...change, role: 'super-admin' },
    null,
    [],
  ])('rejects an invalid change: %j', (input) => {
    expect(staffTestChecklistItemsChangeSchema.safeParse(input).success).toBe(false);
  });
});
