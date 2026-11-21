import type { PublicNotice } from '../types/public-notice';

type NoticeTarget = Readonly<{
  test_id: string;
  room_id: string | null;
  payment_room_id: string | null;
}>;

export function selectHospitalNotices(notices: readonly PublicNotice[]): PublicNotice[] {
  return notices.filter((notice) => notice.test_id === null);
}

export function selectTestNotices(
  notices: readonly PublicNotice[],
  test: NoticeTarget,
): PublicNotice[] {
  return notices.filter((notice) => {
    if (notice.test_id !== null) {
      return notice.test_id === test.test_id;
    }

    return (
      notice.room_id === null ||
      notice.room_id === test.room_id ||
      notice.room_id === test.payment_room_id
    );
  });
}

export function selectTestLinkedNotices(
  notices: readonly PublicNotice[],
  testId: string,
): PublicNotice[] {
  return notices.filter((notice) => notice.test_id === testId);
}
