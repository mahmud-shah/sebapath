import { describe, expect, it } from 'vitest';

import { combinePlanChecklist } from './combine-plan-checklist';
import { planChecklistSchema, type PlanChecklistSource } from './plan-checklist.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';
const itemId = '50000000-0000-4000-8000-000000000001';

const item = {
  item_id: itemId,
  name_bn: 'প্রেসক্রিপশন',
  name_en: 'Prescription',
  description_bn: null,
  description_en: null,
};

function source(
  testId: string,
  links: PlanChecklistSource['checklist_links'],
): PlanChecklistSource {
  return {
    hospital_id: hospitalId,
    test_id: testId,
    name_bn: 'ডেমো পরীক্ষা',
    name_en: 'Demo test',
    checklist_links: links,
  };
}

describe('combinePlanChecklist', () => {
  it('combines shared items and records each associated test once', () => {
    const link = { item_id: itemId, item };
    const result = combinePlanChecklist([
      source(firstTestId, [link, link]),
      source(secondTestId, [link]),
    ]);

    expect(result.items).toEqual([{ item, testIds: [firstTestId, secondTestId] }]);
    expect(result.incompleteTestIds).toEqual([]);
  });

  it('keeps different item IDs separate even when names match', () => {
    const otherItem = {
      ...item,
      item_id: '50000000-0000-4000-8000-000000000002',
    };

    const result = combinePlanChecklist([
      source(firstTestId, [
        { item_id: itemId, item },
        { item_id: otherItem.item_id, item: otherItem },
      ]),
    ]);

    expect(result.items).toHaveLength(2);
  });

  it('marks empty and missing item information as incomplete', () => {
    const result = combinePlanChecklist([
      source(firstTestId, []),
      source(secondTestId, [{ item_id: itemId, item: null }]),
    ]);

    expect(result.items).toEqual([]);
    expect(result.incompleteTestIds).toEqual([firstTestId, secondTestId]);
  });

  it('retains valid items while reporting an unnamed item', () => {
    const result = combinePlanChecklist([
      source(firstTestId, [
        { item_id: itemId, item },
        {
          item_id: '50000000-0000-4000-8000-000000000002',
          item: {
            ...item,
            item_id: '50000000-0000-4000-8000-000000000002',
            name_bn: ' ',
            name_en: null,
          },
        },
      ]),
    ]);

    expect(result.items).toHaveLength(1);
    expect(result.incompleteTestIds).toEqual([firstTestId]);
  });

  it('withholds conflicting versions and marks affected tests incomplete', () => {
    const result = combinePlanChecklist([
      source(firstTestId, [{ item_id: itemId, item }]),
      source(secondTestId, [
        {
          item_id: itemId,
          item: { ...item, description_en: 'Changed instructions' },
        },
      ]),
    ]);

    expect(result.items).toEqual([]);
    expect(result.incompleteTestIds).toEqual([firstTestId, secondTestId]);
  });
});

describe('planChecklistSchema', () => {
  it('accepts the checklist portion of a detail response', () => {
    expect(
      planChecklistSchema.safeParse(source(firstTestId, [{ item_id: itemId, item }])).success,
    ).toBe(true);
  });

  it('rejects a nested item with a different ID', () => {
    expect(
      planChecklistSchema.safeParse(
        source(firstTestId, [
          {
            item_id: itemId,
            item: {
              ...item,
              item_id: '50000000-0000-4000-8000-000000000002',
            },
          },
        ]),
      ).success,
    ).toBe(false);
  });

  it('rejects an omitted checklist instead of treating it as empty', () => {
    expect(
      planChecklistSchema.safeParse({
        hospital_id: hospitalId,
        test_id: firstTestId,
        name_bn: 'ডেমো পরীক্ষা',
        name_en: 'Demo test',
      }).success,
    ).toBe(false);
  });
});
