import { describe, expect, it } from 'vitest';

import { hospitalAdminChangeSchema } from './hospital-admin-change.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const userId = '99000000-0000-4000-8000-000000000001';

const newAssignment = {
  hospitalId,
  userId,
  isActive: true,
  expectedRevision: null,
};

describe('hospital admin change validation', () => {
  it('accepts a new assignment with an explicit null revision', () => {
    expect(hospitalAdminChangeSchema.parse(newAssignment)).toEqual(newAssignment);
  });

  it.each([true, false])('accepts an existing membership change with isActive=%s', (isActive) => {
    const input = {
      ...newAssignment,
      isActive,
      expectedRevision: 3,
    };

    expect(hospitalAdminChangeSchema.parse(input)).toEqual(input);
  });

  it('accepts revision zero when revoking the first assignment', () => {
    expect(
      hospitalAdminChangeSchema.safeParse({
        ...newAssignment,
        isActive: false,
        expectedRevision: 0,
      }).success,
    ).toBe(true);
  });

  it('rejects revocation without an existing revision', () => {
    const result = hospitalAdminChangeSchema.safeParse({
      ...newAssignment,
      isActive: false,
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === 'expectedRevision')).toBe(true);
    }
  });

  it.each(['hospitalId', 'userId', 'isActive', 'expectedRevision'])(
    'requires %s to be explicitly supplied',
    (field) => {
      const input: Record<string, unknown> = { ...newAssignment };
      delete input[field];

      expect(hospitalAdminChangeSchema.safeParse(input).success).toBe(false);
    },
  );

  it.each(['hospitalId', 'userId'])('rejects an invalid %s', (field) => {
    for (const value of ['', '599d31dffaa3', null, 123, ` ${hospitalId} `]) {
      expect(
        hospitalAdminChangeSchema.safeParse({
          ...newAssignment,
          [field]: value,
        }).success,
      ).toBe(false);
    }
  });

  it.each(['true', 'false', 1, 0, null, undefined])(
    'rejects a non-boolean active flag: %s',
    (isActive) => {
      expect(
        hospitalAdminChangeSchema.safeParse({
          ...newAssignment,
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
      hospitalAdminChangeSchema.safeParse({
        ...newAssignment,
        expectedRevision,
      }).success,
    ).toBe(false);
  });

  it('accepts the largest exactly representable revision', () => {
    expect(
      hospitalAdminChangeSchema.safeParse({
        ...newAssignment,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }).success,
    ).toBe(true);
  });

  it.each(['actorUserId', 'role', 'isSuperAdmin'])(
    'rejects an unexpected authority field: %s',
    (field) => {
      expect(
        hospitalAdminChangeSchema.safeParse({
          ...newAssignment,
          [field]: 'untrusted',
        }).success,
      ).toBe(false);
    },
  );

  it.each([null, undefined, [], 'assignment'])('rejects a non-object request: %s', (input) => {
    expect(hospitalAdminChangeSchema.safeParse(input).success).toBe(false);
  });
});
