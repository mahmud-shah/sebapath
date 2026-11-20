import { describe, expect, it } from 'vitest';

import { staffNoticeChangeSchema, staffNoticeSchema } from './staff-notice.schema';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const noticeId = '70000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';
const roomId = '30000000-0000-4000-8000-000000000001';

const newNotice = {
  hospitalId,
  noticeId: null,
  testId: null,
  roomId: null,
  titleBn: 'এক্স-রে বন্ধ',
  titleEn: 'X-ray closed',
  messageBn: 'মেশিন মেরামত চলছে।',
  messageEn: 'The machine is under repair.',
  noticeType: 'service_unavailable',
  startsAt: null,
  endsAt: null,
  isActive: true,
  expectedRevision: null,
};

const existingNotice = {
  ...newNotice,
  noticeId,
  testId,
  roomId,
  startsAt: '2026-11-21T03:00:00.123456+00:00',
  endsAt: '2026-11-22T09:00:00+06:00',
  expectedRevision: 3,
};

const savedNotice = {
  notice_id: noticeId,
  hospital_id: hospitalId,
  test_id: testId,
  room_id: null,
  title_bn: 'এক্স-রে বন্ধ',
  title_en: 'X-ray closed',
  message_bn: 'মেশিন মেরামত চলছে।',
  message_en: 'The machine is under repair.',
  notice_type: 'service_unavailable',
  starts_at: '2026-11-21T03:00:00.123456+00:00',
  ends_at: null,
  is_active: true,
  revision: 0,
};

function accepted(input: unknown) {
  return staffNoticeChangeSchema.safeParse(input).success;
}

describe('staff notice change validation', () => {
  it('accepts a new notice that starts when saved', () => {
    expect(staffNoticeChangeSchema.parse(newNotice)).toEqual(newNotice);
  });

  it('accepts an existing notice with links and times', () => {
    expect(staffNoticeChangeSchema.parse(existingNotice)).toEqual(existingNotice);
  });

  it('normalizes IDs and trims ordinary spaces', () => {
    const result = staffNoticeChangeSchema.parse({
      ...existingNotice,
      noticeId: noticeId.toUpperCase(),
      testId: testId.toUpperCase(),
      titleBn: '  এক্স-রে বন্ধ  ',
      messageEn: '  The machine is under repair.  ',
    });

    expect(result.noticeId).toBe(noticeId);
    expect(result.testId).toBe(testId);
    expect(result.titleBn).toBe('এক্স-রে বন্ধ');
    expect(result.messageEn).toBe('The machine is under repair.');
  });

  it.each(['general', 'service_unavailable', 'schedule_change', 'relocation'])(
    'accepts the %s type',
    (noticeType) => {
      expect(accepted({ ...newNotice, noticeType })).toBe(true);
    },
  );

  it.each(['holiday', '', null])('rejects the type %j', (noticeType) => {
    expect(accepted({ ...newNotice, noticeType })).toBe(false);
  });

  it.each([
    { field: 'titleBn', max: 240 },
    { field: 'titleEn', max: 240 },
    { field: 'messageBn', max: 3000 },
    { field: 'messageEn', max: 3000 },
  ])('limits $field to $max characters', ({ field, max }) => {
    expect(accepted({ ...newNotice, [field]: '𐐀'.repeat(max) })).toBe(true);
    expect(accepted({ ...newNotice, [field]: '𐐀'.repeat(max + 1) })).toBe(false);
    expect(accepted({ ...newNotice, [field]: '   ' })).toBe(false);
    expect(accepted({ ...newNotice, [field]: null })).toBe(false);
  });

  it('accepts an end without a start', () => {
    expect(accepted({ ...newNotice, endsAt: '2030-01-01T00:00:00+06:00' })).toBe(true);
  });

  it.each([
    { name: 'the same time', endsAt: '2026-11-21T09:00:00.123456+06:00' },
    { name: 'one microsecond earlier', endsAt: '2026-11-21T03:00:00.123455Z' },
  ])('reports an end at $name as the start on the end field', ({ endsAt }) => {
    const result = staffNoticeChangeSchema.safeParse({ ...existingNotice, endsAt });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['endsAt']]);
  });

  it('accepts an end one microsecond after the start', () => {
    expect(accepted({ ...existingNotice, endsAt: '2026-11-21T03:00:00.123457Z' })).toBe(true);
  });

  it.each([
    '2026-11-21',
    '2026-11-21T09:00',
    '2026-11-21T09:00:00',
    '2026-11-21T03:00:00.1234567Z',
    'tomorrow',
  ])('rejects the time %j', (startsAt) => {
    expect(accepted({ ...newNotice, startsAt })).toBe(false);
    expect(accepted({ ...newNotice, endsAt: startsAt })).toBe(false);
  });

  it('rejects a revision for a new notice and requires one for an existing notice', () => {
    expect(accepted({ ...newNotice, expectedRevision: 0 })).toBe(false);
    expect(accepted({ ...existingNotice, expectedRevision: null })).toBe(false);
  });

  it.each([-1, 0.5, Number.MAX_SAFE_INTEGER + 1, '0'])(
    'rejects the revision %j',
    (expectedRevision) => {
      expect(accepted({ ...existingNotice, expectedRevision })).toBe(false);
    },
  );

  it.each(['hospitalId', 'noticeId', 'testId', 'roomId'])('rejects an invalid %s', (field) => {
    expect(accepted({ ...existingNotice, [field]: 'not-a-uuid' })).toBe(false);
  });

  it.each(Object.keys(newNotice))('requires the %s field', (field) => {
    const input: Record<string, unknown> = { ...newNotice };
    delete input[field];

    expect(accepted(input)).toBe(false);
  });

  it.each([{ ...newNotice, isActive: 'true' }, { ...newNotice, role: 'super-admin' }, null, []])(
    'rejects %j',
    (input) => {
      expect(accepted(input)).toBe(false);
    },
  );
});

describe('saved staff notice validation', () => {
  it('accepts the notice returned by the database', () => {
    expect(staffNoticeSchema.parse(savedNotice)).toEqual(savedNotice);
  });

  it('accepts an end after the start', () => {
    const input = { ...savedNotice, ends_at: '2026-11-21T03:00:01Z' };

    expect(staffNoticeSchema.parse(input)).toEqual(input);
  });

  it.each([
    { ...savedNotice, ends_at: savedNotice.starts_at },
    { ...savedNotice, starts_at: null },
    { ...savedNotice, notice_type: 'holiday' },
    { ...savedNotice, title_en: '' },
    { ...savedNotice, revision: -1 },
    { ...savedNotice, room_id: 'invalid' },
    { ...savedNotice, created_at: savedNotice.starts_at },
  ])('rejects invalid saved data: %j', (input) => {
    expect(staffNoticeSchema.safeParse(input).success).toBe(false);
  });

  it.each(Object.keys(savedNotice))('requires the returned %s field', (field) => {
    const input: Record<string, unknown> = { ...savedNotice };
    delete input[field];

    expect(staffNoticeSchema.safeParse(input).success).toBe(false);
  });
});
