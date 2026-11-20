import { describe, expect, it } from 'vitest';

import {
  staffNoticesQuerySchema,
  staffNoticesResponseSchema,
} from './staff-notices-response.schema';

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';

const notice = {
  notice_id: '70000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  test_id: null,
  room_id: null,
  title_bn: 'এক্স-রে বন্ধ',
  title_en: 'X-ray closed',
  message_bn: 'মেশিন মেরামত চলছে।',
  message_en: 'The machine is under repair.',
  notice_type: 'service_unavailable',
  starts_at: '2026-11-21T03:00:00+00:00',
  ends_at: null,
  is_active: false,
  revision: 2,
};

const response = {
  user_id: userId,
  hospital_id: hospitalId,
  notices: [notice, { ...notice, notice_id: '70000000-0000-4000-8000-000000000002' }],
};

describe('staff notices query validation', () => {
  it('normalizes the hospital ID', () => {
    expect(staffNoticesQuerySchema.parse({ hospitalId: hospitalId.toUpperCase() })).toEqual({
      hospitalId,
    });
  });

  it.each([{}, { hospitalId: 'invalid' }, { hospitalId, extra: true }])('rejects %j', (input) => {
    expect(staffNoticesQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('staff notices response validation', () => {
  it('accepts every notice of the hospital', () => {
    expect(staffNoticesResponseSchema.parse(response)).toEqual(response);
  });

  it('accepts a hospital without notices', () => {
    expect(staffNoticesResponseSchema.parse({ ...response, notices: [] }).notices).toEqual([]);
  });

  it('rejects a notice from another hospital', () => {
    expect(
      staffNoticesResponseSchema.safeParse({
        ...response,
        notices: [{ ...notice, hospital_id: '10000000-0000-4000-8000-000000000002' }],
      }).success,
    ).toBe(false);
  });

  it('rejects a repeated notice ID', () => {
    expect(
      staffNoticesResponseSchema.safeParse({
        ...response,
        notices: [notice, { ...notice, notice_id: notice.notice_id.toUpperCase() }],
      }).success,
    ).toBe(false);
  });

  it.each([
    { ...response, items: [] },
    { ...response, notices: [{ ...notice, revision: '2' }] },
    { user_id: userId, hospital_id: hospitalId },
    { ...response, user_id: 'invalid' },
  ])('rejects an invalid response: %j', (input) => {
    expect(staffNoticesResponseSchema.safeParse(input).success).toBe(false);
  });
});
