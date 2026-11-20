import type { StaffNotice, StaffNoticeChange } from '../types/staff-notice';
import { timestampsMatch } from './notice-time';

export function savedNoticeMatchesChange(saved: StaffNotice, change: StaffNoticeChange): boolean {
  return (
    saved.hospital_id === change.hospitalId &&
    (change.noticeId === null || saved.notice_id === change.noticeId) &&
    saved.test_id === change.testId &&
    saved.room_id === change.roomId &&
    saved.title_bn === change.titleBn &&
    saved.title_en === change.titleEn &&
    saved.message_bn === change.messageBn &&
    saved.message_en === change.messageEn &&
    saved.notice_type === change.noticeType &&
    (change.startsAt === null || timestampsMatch(change.startsAt, saved.starts_at)) &&
    timestampsMatch(change.endsAt, saved.ends_at) &&
    saved.is_active === change.isActive
  );
}
