import { describe, expect, it } from 'vitest';

import { staffAccessSchema } from './staff-access.schema';

const userId = '98000000-0000-4000-8000-000000000001';
const firstHospitalId = '10000000-0000-4000-8000-000000000001';
const secondHospitalId = '10000000-0000-4000-8000-000000000002';

describe('staffAccessSchema', () => {
  it.each(['none', 'super-admin'] as const)('accepts %s with no individual assignments', (role) => {
    const value = {
      user_id: userId,
      role,
      hospital_ids: [],
    };

    expect(staffAccessSchema.parse(value)).toEqual(value);
  });

  it('accepts a hospital administrator with distinct assignments', () => {
    const value = {
      user_id: userId,
      role: 'hospital-admin',
      hospital_ids: [firstHospitalId, secondHospitalId],
    };

    expect(staffAccessSchema.parse(value)).toEqual(value);
  });

  it.each([
    {
      name: 'unknown role',
      value: { user_id: userId, role: 'admin', hospital_ids: [] },
    },
    {
      name: 'missing user',
      value: { role: 'none', hospital_ids: [] },
    },
    {
      name: 'invalid user ID',
      value: { user_id: 'invalid', role: 'none', hospital_ids: [] },
    },
    {
      name: 'missing assignments',
      value: { user_id: userId, role: 'none' },
    },
    {
      name: 'null assignments',
      value: { user_id: userId, role: 'none', hospital_ids: null },
    },
    {
      name: 'unassigned hospital administrator',
      value: { user_id: userId, role: 'hospital-admin', hospital_ids: [] },
    },
    {
      name: 'invalid hospital ID',
      value: {
        user_id: userId,
        role: 'hospital-admin',
        hospital_ids: ['invalid'],
      },
    },
    {
      name: 'duplicate assignments',
      value: {
        user_id: userId,
        role: 'hospital-admin',
        hospital_ids: [firstHospitalId, firstHospitalId],
      },
    },
    {
      name: 'assignments without a role',
      value: {
        user_id: userId,
        role: 'none',
        hospital_ids: [firstHospitalId],
      },
    },
    {
      name: 'unexpected Super Admin assignments',
      value: {
        user_id: userId,
        role: 'super-admin',
        hospital_ids: [firstHospitalId],
      },
    },
    {
      name: 'unexpected permission field',
      value: {
        user_id: userId,
        role: 'none',
        hospital_ids: [],
        can_manage_everything: true,
      },
    },
    { name: 'null response', value: null },
    { name: 'array response', value: [] },
  ])('rejects $name', ({ value }) => {
    expect(staffAccessSchema.safeParse(value).success).toBe(false);
  });
});
