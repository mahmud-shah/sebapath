import { describe, expect, it } from 'vitest';

import {
  staffChecklistItemChangeSchema,
  staffChecklistItemSchema,
} from './staff-checklist-item.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const itemId = 'a2000000-0000-4000-8000-000000000001';

const newItem = {
  hospitalId,
  itemId: null,
  slug: 'previous-reports',
  nameBn: 'আগের রিপোর্ট',
  nameEn: 'Previous reports',
  descriptionBn: null,
  descriptionEn: null,
  isActive: true,
  expectedRevision: null,
};

const existingItem = {
  ...newItem,
  itemId,
  expectedRevision: 0,
};

const savedItem = {
  item_id: itemId,
  hospital_id: hospitalId,
  slug: 'previous-reports',
  name_bn: 'আগের রিপোর্ট',
  name_en: 'Previous reports',
  description_bn: null,
  description_en: null,
  is_active: true,
  revision: 0,
};

describe('staff item change validation', () => {
  it('accepts creation with explicit null identity and revision', () => {
    expect(staffChecklistItemChangeSchema.parse(newItem)).toEqual(newItem);
  });

  it('accepts creating an inactive item', () => {
    const input = { ...newItem, isActive: false };

    expect(staffChecklistItemChangeSchema.parse(input)).toEqual(input);
  });

  it.each([true, false])('accepts an existing item with isActive=%s', (isActive) => {
    const input = { ...existingItem, isActive };

    expect(staffChecklistItemChangeSchema.parse(input)).toEqual(input);
  });

  it('normalizes UUID case and ordinary spaces around names', () => {
    const result = staffChecklistItemChangeSchema.parse({
      ...existingItem,
      itemId: itemId.toUpperCase(),
      nameBn: '  আগের রিপোর্ট  ',
      nameEn: '  Previous reports  ',
    });

    expect(result.itemId).toBe(itemId);
    expect(result.nameBn).toBe(newItem.nameBn);
    expect(result.nameEn).toBe(newItem.nameEn);
  });

  it('rejects a revision supplied for a new item', () => {
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...newItem,
        expectedRevision: 0,
      }).success,
    ).toBe(false);
  });

  it('rejects an existing item without its revision', () => {
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...existingItem,
        expectedRevision: null,
      }).success,
    ).toBe(false);
  });

  it.each([
    'hospitalId',
    'itemId',
    'slug',
    'nameBn',
    'nameEn',
    'descriptionBn',
    'descriptionEn',
    'isActive',
    'expectedRevision',
  ] as const)('requires the %s field', (field) => {
    const input: Record<string, unknown> = { ...newItem };
    delete input[field];

    expect(staffChecklistItemChangeSchema.safeParse(input).success).toBe(false);
  });

  it.each(['hospitalId', 'itemId'] as const)('rejects an invalid %s', (field) => {
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...existingItem,
        [field]: 'not-a-uuid',
      }).success,
    ).toBe(false);
  });

  it.each([
    '',
    'x',
    'Previous-reports',
    '-reports',
    'reports-',
    'previous--reports',
    'previous_reports',
    'previous reports',
    'reports\n',
    ' reports',
    'reports ',
    'a'.repeat(121),
  ])('rejects the invalid slug %j', (slug) => {
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...newItem,
        slug,
      }).success,
    ).toBe(false);
  });

  it.each(['ab', 'a'.repeat(120)])('accepts a slug at a length boundary', (slug) => {
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...newItem,
        slug,
      }).success,
    ).toBe(true);
  });

  it.each(['nameBn', 'nameEn'] as const)('rejects blank or oversized %s', (field) => {
    for (const value of ['', '   ', 'ক'.repeat(241)]) {
      expect(
        staffChecklistItemChangeSchema.safeParse({
          ...newItem,
          [field]: value,
        }).success,
      ).toBe(false);
    }
  });

  it('accepts names containing exactly 240 Unicode code points', () => {
    const name = '𐐀'.repeat(240);

    expect(name.length).toBe(480);
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...newItem,
        nameEn: name,
      }).success,
    ).toBe(true);
  });

  it('rejects names containing more than 240 Unicode code points', () => {
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...newItem,
        nameEn: '𐐀'.repeat(241),
      }).success,
    ).toBe(false);
  });

  it('accepts and trims a description given in both languages', () => {
    const result = staffChecklistItemChangeSchema.parse({
      ...newItem,
      descriptionBn: '  মূল কপি সঙ্গে আনুন  ',
      descriptionEn: '  Bring the original copy  ',
    });

    expect(result.descriptionBn).toBe('মূল কপি সঙ্গে আনুন');
    expect(result.descriptionEn).toBe('Bring the original copy');
  });

  it.each([
    { descriptionBn: 'মূল কপি সঙ্গে আনুন', descriptionEn: null, path: 'descriptionEn' },
    { descriptionBn: null, descriptionEn: 'Bring the original copy', path: 'descriptionBn' },
  ])('reports a one-language description on the missing $path', (input) => {
    const result = staffChecklistItemChangeSchema.safeParse({
      ...newItem,
      descriptionBn: input.descriptionBn,
      descriptionEn: input.descriptionEn,
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([input.path]);
  });

  it.each(['descriptionBn', 'descriptionEn'] as const)(
    'rejects a blank or oversized %s',
    (field) => {
      for (const value of ['', '   ', 'ক'.repeat(1001)]) {
        expect(
          staffChecklistItemChangeSchema.safeParse({
            ...newItem,
            descriptionBn: 'মূল কপি',
            descriptionEn: 'Original copy',
            [field]: value,
          }).success,
        ).toBe(false);
      }
    },
  );

  it('accepts descriptions containing exactly 1000 Unicode code points', () => {
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...newItem,
        descriptionBn: '𐐀'.repeat(1000),
        descriptionEn: '𐐀'.repeat(1000),
      }).success,
    ).toBe(true);
  });

  it.each(['true', 'false', 1, 0, null])('rejects a non-boolean active flag: %j', (isActive) => {
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...newItem,
        isActive,
      }).success,
    ).toBe(false);
  });

  it.each([-1, 0.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, '0', ''])(
    'rejects an invalid revision: %s',
    (expectedRevision) => {
      expect(
        staffChecklistItemChangeSchema.safeParse({
          ...existingItem,
          expectedRevision,
        }).success,
      ).toBe(false);
    },
  );

  it('accepts the largest safe integer as an expected revision', () => {
    expect(
      staffChecklistItemChangeSchema.safeParse({
        ...existingItem,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }).success,
    ).toBe(true);
  });

  it.each(['actorUserId', 'role', 'revision', 'unexpected'])(
    'rejects the unexpected field %s',
    (field) => {
      expect(
        staffChecklistItemChangeSchema.safeParse({
          ...newItem,
          [field]: 'unexpected',
        }).success,
      ).toBe(false);
    },
  );

  it.each([null, undefined, [], 'item', 1])('rejects non-object input: %j', (input) => {
    expect(staffChecklistItemChangeSchema.safeParse(input).success).toBe(false);
  });
});

describe('saved staff item validation', () => {
  it('accepts the item returned by the save function', () => {
    expect(staffChecklistItemSchema.parse(savedItem)).toEqual(savedItem);
  });

  it('preserves inactive status and the returned revision', () => {
    const input = {
      ...savedItem,
      is_active: false,
      revision: 7,
    };

    expect(staffChecklistItemSchema.parse(input)).toEqual(input);
  });

  it('normalizes the returned item UUID', () => {
    const result = staffChecklistItemSchema.parse({
      ...savedItem,
      item_id: itemId.toUpperCase(),
    });

    expect(result.item_id).toBe(itemId);
  });

  it.each([
    'item_id',
    'hospital_id',
    'slug',
    'name_bn',
    'name_en',
    'description_bn',
    'description_en',
    'is_active',
    'revision',
  ] as const)('requires the returned %s field', (field) => {
    const input: Record<string, unknown> = { ...savedItem };
    delete input[field];

    expect(staffChecklistItemSchema.safeParse(input).success).toBe(false);
  });

  it.each(['item_id', 'hospital_id'] as const)('rejects an invalid returned %s', (field) => {
    expect(
      staffChecklistItemSchema.safeParse({
        ...savedItem,
        [field]: 'invalid',
      }).success,
    ).toBe(false);
  });

  it.each([null, -1, 0.5, Number.MAX_SAFE_INTEGER + 1, '0'])(
    'rejects an invalid returned revision: %j',
    (revision) => {
      expect(
        staffChecklistItemSchema.safeParse({
          ...savedItem,
          revision,
        }).success,
      ).toBe(false);
    },
  );

  it('accepts a returned description in both languages', () => {
    const input = {
      ...savedItem,
      description_bn: 'মূল কপি সঙ্গে আনুন',
      description_en: 'Bring the original copy',
    };

    expect(staffChecklistItemSchema.parse(input)).toEqual(input);
  });

  it.each([
    { description_bn: 'মূল কপি সঙ্গে আনুন', description_en: null },
    { description_bn: null, description_en: 'Bring the original copy' },
  ])('rejects a returned description in only one language', (description) => {
    expect(staffChecklistItemSchema.safeParse({ ...savedItem, ...description }).success).toBe(
      false,
    );
  });

  it('rejects a non-boolean returned active flag', () => {
    expect(
      staffChecklistItemSchema.safeParse({
        ...savedItem,
        is_active: 'false',
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected response fields', () => {
    expect(
      staffChecklistItemSchema.safeParse({
        ...savedItem,
        actor_user_id: itemId,
      }).success,
    ).toBe(false);
  });

  it('rejects an API envelope where an item object is expected', () => {
    expect(staffChecklistItemSchema.safeParse({ data: savedItem }).success).toBe(false);
  });
});
