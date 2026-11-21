import { describe, expect, it } from 'vitest';

import { superAdminChangeSchema } from './super-admin-change.schema';

const userId = '99000000-0000-4000-8000-000000000001';

const newMembership = {
  userId,
  isActive: true,
  expectedRevision: null,
};

describe('super admin change validation', () => {
  it('accepts a new membership with an explicit null revision', () => {
    expect(superAdminChangeSchema.parse(newMembership)).toEqual(newMembership);
  });

  it.each([true, false])('accepts an existing membership change with isActive=%s', (isActive) => {
    const input = {
      ...newMembership,
      isActive,
      expectedRevision: 3,
    };

    expect(superAdminChangeSchema.parse(input)).toEqual(input);
  });

  it('accepts revision zero when revoking the first membership', () => {
    expect(
      superAdminChangeSchema.safeParse({
        ...newMembership,
        isActive: false,
        expectedRevision: 0,
      }).success,
    ).toBe(true);
  });

  it('rejects revocation without an existing revision', () => {
    const result = superAdminChangeSchema.safeParse({
      ...newMembership,
      isActive: false,
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === 'expectedRevision')).toBe(true);
    }
  });

  it.each(['userId', 'isActive', 'expectedRevision'])(
    'requires %s to be explicitly supplied',
    (field) => {
      const input: Record<string, unknown> = { ...newMembership };
      delete input[field];

      expect(superAdminChangeSchema.safeParse(input).success).toBe(false);
    },
  );

  it.each(['', '599d31dffaa3', null, 123, ` ${userId} `])(
    'rejects an invalid user ID: %j',
    (value) => {
      expect(
        superAdminChangeSchema.safeParse({
          ...newMembership,
          userId: value,
        }).success,
      ).toBe(false);
    },
  );

  it.each(['true', 'false', 1, 0, null, undefined])(
    'rejects a non-boolean active flag: %s',
    (isActive) => {
      expect(
        superAdminChangeSchema.safeParse({
          ...newMembership,
          isActive,
        }).success,
      ).toBe(false);
    },
  );

  it.each([
    -1,
    0.5,
    Number.MAX_SAFE_INTEGER + 1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    '0',
    '',
    undefined,
  ])('rejects an invalid revision: %s', (expectedRevision) => {
    expect(
      superAdminChangeSchema.safeParse({
        ...newMembership,
        expectedRevision,
      }).success,
    ).toBe(false);
  });

  it('accepts the largest exactly representable revision', () => {
    expect(
      superAdminChangeSchema.safeParse({
        ...newMembership,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }).success,
    ).toBe(true);
  });

  it.each(['actorUserId', 'role', 'isSuperAdmin', 'hospitalId'])(
    'rejects an unexpected authority field: %s',
    (field) => {
      expect(
        superAdminChangeSchema.safeParse({
          ...newMembership,
          [field]: 'untrusted',
        }).success,
      ).toBe(false);
    },
  );

  it.each([null, undefined, [], 'membership'])('rejects a non-object request: %s', (input) => {
    expect(superAdminChangeSchema.safeParse(input).success).toBe(false);
  });
});
