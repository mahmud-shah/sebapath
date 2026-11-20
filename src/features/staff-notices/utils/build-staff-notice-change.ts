import type { StaffNotice } from '../types/staff-notice';
import { hospitalLocalToTimestamp, hospitalTimestampToLocal } from './notice-time';
import type { noticeTypes } from './staff-notice.schema';

export type StaffNoticeFormValues = Readonly<{
  noticeType: (typeof noticeTypes)[number];
  testId: string;
  roomId: string;
  titleBn: string;
  titleEn: string;
  messageBn: string;
  messageEn: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}>;

export function getStaffNoticeFormValues(notice: StaffNotice | null): StaffNoticeFormValues {
  return {
    noticeType: notice?.notice_type ?? 'general',
    testId: notice?.test_id ?? '',
    roomId: notice?.room_id ?? '',
    titleBn: notice?.title_bn ?? '',
    titleEn: notice?.title_en ?? '',
    messageBn: notice?.message_bn ?? '',
    messageEn: notice?.message_en ?? '',
    startsAt: notice === null ? '' : hospitalTimestampToLocal(notice.starts_at),
    endsAt: notice?.ends_at ? hospitalTimestampToLocal(notice.ends_at) : '',
    isActive: notice?.is_active ?? true,
  };
}

function toTimestamp(local: string, stored: string | null): string | null {
  if (local === '') {
    return null;
  }

  // An untouched time keeps its stored precision, so it is not saved as a change.
  if (stored !== null && hospitalTimestampToLocal(stored) === local) {
    return stored;
  }

  return hospitalLocalToTimestamp(local) ?? local;
}

export function buildStaffNoticeChange(
  hospitalId: string,
  notice: StaffNotice | null,
  values: StaffNoticeFormValues,
) {
  return {
    hospitalId,
    noticeId: notice?.notice_id ?? null,
    testId: values.testId === '' ? null : values.testId,
    roomId: values.roomId === '' ? null : values.roomId,
    titleBn: values.titleBn,
    titleEn: values.titleEn,
    messageBn: values.messageBn,
    messageEn: values.messageEn,
    noticeType: values.noticeType,
    startsAt: toTimestamp(values.startsAt, notice?.starts_at ?? null),
    endsAt: toTimestamp(values.endsAt, notice?.ends_at ?? null),
    isActive: values.isActive,
    expectedRevision: notice?.revision ?? null,
  };
}
