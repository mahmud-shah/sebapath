import { describe, expect, it } from 'vitest';

import {
  staffChecklistItemsQuerySchema,
  staffChecklistItemsResponseSchema,
} from './staff-checklist-items-response.schema';

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const otherHospitalId = '10000000-0000-4000-8000-00000000000b';

const item = {
  item_id: '20000000-0000-4000-8000-00000000000a',
  hospital_id: hospitalId,
  slug: 'national-id-card',
  name_bn: 'জাতীয় পরিচয়পত্র',
  name_en: 'National ID card',
  description_bn: null,
  description_en: null,
  is_active: true,
  revision: 3,
};

function response() {
  return {
    user_id: userId,
    hospital_id: hospitalId,
    items: [{ ...item }],
  };
}

describe('staff items query validation', () => {
  it('accepts and normalizes a hospital ID', () => {
    expect(
      staffChecklistItemsQuerySchema.parse({
        hospitalId: hospitalId.toUpperCase(),
      }),
    ).toEqual({ hospitalId });
  });

  it.each([undefined, null, '', 'invalid', 123])('rejects an invalid hospital ID: %j', (value) => {
    expect(
      staffChecklistItemsQuerySchema.safeParse({
        hospitalId: value,
      }).success,
    ).toBe(false);
  });

  it('requires a hospital ID', () => {
    expect(staffChecklistItemsQuerySchema.safeParse({}).success).toBe(false);
  });

  it('rejects caller-supplied authority fields', () => {
    expect(
      staffChecklistItemsQuerySchema.safeParse({
        hospitalId,
        userId,
        role: 'super-admin',
      }).success,
    ).toBe(false);
  });
});

describe('staff items response validation', () => {
  it('accepts a valid response', () => {
    expect(staffChecklistItemsResponseSchema.parse(response())).toEqual(response());
  });

  it('accepts an empty item list', () => {
    const value = {
      user_id: userId,
      hospital_id: hospitalId,
      items: [],
    };

    expect(staffChecklistItemsResponseSchema.parse(value)).toEqual(value);
  });

  it('preserves inactive items and their revisions', () => {
    const value = response();
    value.items[0] = {
      ...item,
      is_active: false,
      revision: 8,
    };

    expect(staffChecklistItemsResponseSchema.parse(value)).toEqual(value);
  });

  it('normalizes UUIDs before checking hospital consistency', () => {
    const value = {
      user_id: userId.toUpperCase(),
      hospital_id: hospitalId.toUpperCase(),
      items: [
        {
          ...item,
          item_id: item.item_id.toUpperCase(),
          hospital_id: hospitalId,
        },
      ],
    };

    expect(staffChecklistItemsResponseSchema.parse(value)).toEqual(response());
  });

  it('preserves the supplied item order', () => {
    const secondItem = {
      ...item,
      item_id: '20000000-0000-4000-8000-00000000000b',
      slug: 'cardiology',
      name_bn: 'কার্ডিওলজি',
      name_en: 'Cardiology',
      description_bn: null,
      description_en: null,
    };

    const value = {
      ...response(),
      items: [item, secondItem],
    };

    expect(staffChecklistItemsResponseSchema.parse(value).items).toEqual([item, secondItem]);
  });

  it('rejects an item belonging to another hospital', () => {
    const value = {
      ...response(),
      items: [{ ...item, hospital_id: otherHospitalId }],
    };

    expect(staffChecklistItemsResponseSchema.safeParse(value).success).toBe(false);
  });

  it('rejects duplicate item IDs with different slugs', () => {
    const value = {
      ...response(),
      items: [item, { ...item, slug: 'cardiology' }],
    };

    expect(staffChecklistItemsResponseSchema.safeParse(value).success).toBe(false);
  });

  it('rejects duplicate item IDs regardless of UUID letter case', () => {
    const value = {
      ...response(),
      items: [
        item,
        {
          ...item,
          item_id: item.item_id.toUpperCase(),
          slug: 'cardiology',
        },
      ],
    };

    expect(staffChecklistItemsResponseSchema.safeParse(value).success).toBe(false);
  });

  it('rejects duplicate slugs with different item IDs', () => {
    const value = {
      ...response(),
      items: [
        item,
        {
          ...item,
          item_id: '20000000-0000-4000-8000-00000000000b',
        },
      ],
    };

    expect(staffChecklistItemsResponseSchema.safeParse(value).success).toBe(false);
  });

  it.each(['user_id', 'hospital_id', 'items'] as const)('requires the %s field', (field) => {
    const value: Record<string, unknown> = response();
    delete value[field];

    expect(staffChecklistItemsResponseSchema.safeParse(value).success).toBe(false);
  });

  it.each(['user_id', 'hospital_id'] as const)('rejects an invalid %s', (field) => {
    expect(
      staffChecklistItemsResponseSchema.safeParse({
        ...response(),
        [field]: 'invalid',
      }).success,
    ).toBe(false);
  });

  it.each([null, {}, 'items', 1])('rejects a non-array item list: %j', (value) => {
    expect(
      staffChecklistItemsResponseSchema.safeParse({
        ...response(),
        items: value,
      }).success,
    ).toBe(false);
  });

  it('rejects the entire response when one item is invalid', () => {
    expect(
      staffChecklistItemsResponseSchema.safeParse({
        ...response(),
        items: [
          item,
          {
            ...item,
            item_id: '20000000-0000-4000-8000-00000000000b',
            slug: 'cardiology',
            revision: -1,
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects unsafe revision integers', () => {
    expect(
      staffChecklistItemsResponseSchema.safeParse({
        ...response(),
        items: [
          {
            ...item,
            revision: Number.MAX_SAFE_INTEGER + 1,
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected response fields', () => {
    expect(
      staffChecklistItemsResponseSchema.safeParse({
        ...response(),
        role: 'super-admin',
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected item fields', () => {
    expect(
      staffChecklistItemsResponseSchema.safeParse({
        ...response(),
        items: [{ ...item, internal_note: 'private' }],
      }).success,
    ).toBe(false);
  });

  it('rejects an API envelope where an RPC response is expected', () => {
    expect(
      staffChecklistItemsResponseSchema.safeParse({
        data: response(),
      }).success,
    ).toBe(false);
  });

  it.each([null, undefined, [], 'response', 1])('rejects non-object input: %j', (value) => {
    expect(staffChecklistItemsResponseSchema.safeParse(value).success).toBe(false);
  });
});
