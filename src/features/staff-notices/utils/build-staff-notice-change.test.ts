import { describe, expect, it } from 'vitest';

import type { StaffNotice } from '../types/staff-notice';
import { buildStaffNoticeChange, getStaffNoticeFormValues } from './build-staff-notice-change';

const hospitalId = '10000000-0000-4000-8000-000000000001';

const notice: StaffNotice = {
  notice_id: '70000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  test_id: '40000000-0000-4000-8000-000000000001',
  room_id: null,
  title_bn: 'এক্স-রে বন্ধ',
  title_en: 'X-ray closed',
  message_bn: 'মেশিন মেরামত চলছে।',
  message_en: 'The machine is under repair.',
  notice_type: 'service_unavailable',
  starts_at: '2026-11-21T03:00:00.123456+00:00',
  ends_at: '2026-11-22T12:00:00+00:00',
  is_active: true,
  revision: 4,
};

describe('getStaffNoticeFormValues', () => {
  it('starts a new notice as general, active and without times', () => {
    expect(getStaffNoticeFormValues(null)).toEqual({
      noticeType: 'general',
      testId: '',
      roomId: '',
      titleBn: '',
      titleEn: '',
      messageBn: '',
      messageEn: '',
      startsAt: '',
      endsAt: '',
      isActive: true,
    });
  });

  it('shows an existing notice in Dhaka time', () => {
    expect(getStaffNoticeFormValues(notice)).toEqual({
      noticeType: 'service_unavailable',
      testId: notice.test_id,
      roomId: '',
      titleBn: notice.title_bn,
      titleEn: notice.title_en,
      messageBn: notice.message_bn,
      messageEn: notice.message_en,
      startsAt: '2026-11-21T09:00',
      endsAt: '2026-11-22T18:00',
      isActive: true,
    });
  });
});

describe('buildStaffNoticeChange', () => {
  it('builds a new notice that starts when saved', () => {
    expect(
      buildStaffNoticeChange(hospitalId, null, {
        ...getStaffNoticeFormValues(null),
        titleBn: 'শিরোনাম',
        titleEn: 'Title',
        messageBn: 'বার্তা',
        messageEn: 'Message',
      }),
    ).toEqual({
      hospitalId,
      noticeId: null,
      testId: null,
      roomId: null,
      titleBn: 'শিরোনাম',
      titleEn: 'Title',
      messageBn: 'বার্তা',
      messageEn: 'Message',
      noticeType: 'general',
      startsAt: null,
      endsAt: null,
      isActive: true,
      expectedRevision: null,
    });
  });

  it('keeps untouched times exactly as stored', () => {
    const change = buildStaffNoticeChange(hospitalId, notice, getStaffNoticeFormValues(notice));

    expect(change.startsAt).toBe(notice.starts_at);
    expect(change.endsAt).toBe(notice.ends_at);
    expect(change.noticeId).toBe(notice.notice_id);
    expect(change.testId).toBe(notice.test_id);
    expect(change.expectedRevision).toBe(4);
  });

  it('converts changed times from Dhaka time', () => {
    const change = buildStaffNoticeChange(hospitalId, notice, {
      ...getStaffNoticeFormValues(notice),
      startsAt: '2026-11-21T10:00',
      endsAt: '2026-11-23T08:30',
    });

    expect(change.startsAt).toBe('2026-11-21T10:00:00+06:00');
    expect(change.endsAt).toBe('2026-11-23T08:30:00+06:00');
  });

  it('removes times that were cleared', () => {
    const change = buildStaffNoticeChange(hospitalId, notice, {
      ...getStaffNoticeFormValues(notice),
      startsAt: '',
      endsAt: '',
    });

    expect(change.startsAt).toBeNull();
    expect(change.endsAt).toBeNull();
  });

  it('passes an unreadable time through so validation can mark it', () => {
    expect(
      buildStaffNoticeChange(hospitalId, null, {
        ...getStaffNoticeFormValues(null),
        endsAt: '2026-02-30T09:00',
      }).endsAt,
    ).toBe('2026-02-30T09:00');
  });

  it('unlinks a test or room cleared in the form', () => {
    const change = buildStaffNoticeChange(hospitalId, notice, {
      ...getStaffNoticeFormValues(notice),
      testId: '',
      roomId: '30000000-0000-4000-8000-000000000001',
    });

    expect(change.testId).toBeNull();
    expect(change.roomId).toBe('30000000-0000-4000-8000-000000000001');
  });
});
