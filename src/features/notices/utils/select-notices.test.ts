import { describe, expect, it } from 'vitest';

import type { PublicNotice } from '../types/public-notice';
import {
  selectHospitalNotices,
  selectTestLinkedNotices,
  selectTestNotices,
} from './select-notices';

const testId = '40000000-0000-4000-8000-000000000001';
const otherTestId = '40000000-0000-4000-8000-000000000002';
const sampleRoomId = '30000000-0000-4000-8000-000000000001';
const paymentRoomId = '30000000-0000-4000-8000-000000000002';
const otherRoomId = '30000000-0000-4000-8000-000000000003';

function notice(id: string, testIdValue: string | null, roomIdValue: string | null): PublicNotice {
  return {
    notice_id: id,
    hospital_id: '10000000-0000-4000-8000-000000000001',
    test_id: testIdValue,
    room_id: roomIdValue,
    title_bn: 'শিরোনাম',
    title_en: 'Title',
    message_bn: 'বার্তা',
    message_en: 'Message',
    notice_type: 'general',
    starts_at: '2026-11-21T03:00:00+00:00',
    ends_at: null,
    updated_at: '2026-11-21T03:00:00+00:00',
  };
}

const notices = [
  notice('hospital', null, null),
  notice('sample-room', null, sampleRoomId),
  notice('payment-room', null, paymentRoomId),
  notice('other-room', null, otherRoomId),
  notice('this-test', testId, null),
  notice('this-test-in-room', testId, otherRoomId),
  notice('other-test', otherTestId, null),
];

function ids(list: readonly PublicNotice[]) {
  return list.map((item) => item.notice_id);
}

describe('selectHospitalNotices', () => {
  it('keeps hospital-wide and room notices in their order and leaves out test notices', () => {
    expect(ids(selectHospitalNotices(notices))).toEqual([
      'hospital',
      'sample-room',
      'payment-room',
      'other-room',
    ]);
  });
});

describe('selectTestNotices', () => {
  it('keeps hospital-wide notices, this test and its rooms', () => {
    expect(
      ids(
        selectTestNotices(notices, {
          test_id: testId,
          room_id: sampleRoomId,
          payment_room_id: paymentRoomId,
        }),
      ),
    ).toEqual(['hospital', 'sample-room', 'payment-room', 'this-test', 'this-test-in-room']);
  });

  it('does not match room notices when the test has no rooms', () => {
    expect(
      ids(selectTestNotices(notices, { test_id: testId, room_id: null, payment_room_id: null })),
    ).toEqual(['hospital', 'this-test', 'this-test-in-room']);
  });

  it('leaves out notices for another test even in one of its rooms', () => {
    expect(
      ids(
        selectTestNotices([notice('other-test-in-room', otherTestId, sampleRoomId)], {
          test_id: testId,
          room_id: sampleRoomId,
          payment_room_id: null,
        }),
      ),
    ).toEqual([]);
  });
});

describe('selectTestLinkedNotices', () => {
  it('keeps only notices linked to the test, including one that also names a room', () => {
    expect(ids(selectTestLinkedNotices(notices, testId))).toEqual([
      'this-test',
      'this-test-in-room',
    ]);
  });
});
