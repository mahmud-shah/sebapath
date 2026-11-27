import { describe, expect, it } from 'vitest';

import {
  hospitalAdminsQuerySchema,
  hospitalAdminsResponseSchema,
  staffEmailSchema,
  staffUserLookupResponseSchema,
  staffUserLookupSchema,
} from './hospital-admin-directory.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const userId = '98000000-0000-4000-8000-000000000001';
const adminId = '98000000-0000-4000-8000-000000000002';

const admin = { user_id: adminId, email: 'admin@example.com', is_active: true, revision: 2 };

describe('staffEmailSchema', () => {
  it('trims and lowercases an email', () => {
    expect(staffEmailSchema.parse('  Admin@Example.COM ')).toBe('admin@example.com');
  });

  it.each(['a@b', `${'x'.repeat(308)}@example.com`])('accepts boundary email %s', (email) => {
    expect(staffEmailSchema.safeParse(email).success).toBe(true);
  });

  it.each([
    '',
    '  ',
    'ab',
    'no-at-sign',
    '@example.com',
    'user@',
    'a@b@example.com',
    'two words@example.com',
    `${'x'.repeat(309)}@example.com`,
  ])('rejects %j', (email) => {
    expect(staffEmailSchema.safeParse(email).success).toBe(false);
  });
});

describe('hospital admin directory schemas', () => {
  it('accepts only a hospital ID query and lowercases it', () => {
    expect(hospitalAdminsQuerySchema.parse({ hospitalId: hospitalId.toUpperCase() })).toEqual({
      hospitalId,
    });
    expect(hospitalAdminsQuerySchema.safeParse({ hospitalId, userId }).success).toBe(false);
  });

  it('accepts a listing with an account without email', () => {
    const data = {
      user_id: userId,
      hospital_id: hospitalId,
      admins: [admin, { ...admin, user_id: userId, email: null, is_active: false }],
    };

    expect(hospitalAdminsResponseSchema.parse(data)).toEqual(data);
  });

  it.each([
    { admins: [admin, admin] },
    { admins: [{ ...admin, revision: -1 }] },
    { admins: [{ ...admin, role: 'super-admin' }] },
    { admins: [{ ...admin, is_active: 'true' }] },
    { extra: true },
  ])('rejects listing %j', (override) => {
    expect(
      hospitalAdminsResponseSchema.safeParse({
        user_id: userId,
        hospital_id: hospitalId,
        admins: [admin],
        ...override,
      }).success,
    ).toBe(false);
  });

  it('accepts only an email lookup request', () => {
    expect(staffUserLookupSchema.parse({ email: ' A@B.C ' })).toEqual({ email: 'a@b.c' });
    expect(staffUserLookupSchema.safeParse({ email: 'a@b.c', hospitalId }).success).toBe(false);
  });

  it('accepts a found or missing account', () => {
    expect(
      staffUserLookupResponseSchema.parse({ email: 'a@b.c', user_id: adminId.toUpperCase() }),
    ).toEqual({ email: 'a@b.c', user_id: adminId });
    expect(staffUserLookupResponseSchema.parse({ email: 'a@b.c', user_id: null })).toEqual({
      email: 'a@b.c',
      user_id: null,
    });
    expect(staffUserLookupResponseSchema.safeParse({ email: 'a@b.c' }).success).toBe(false);
  });
});
