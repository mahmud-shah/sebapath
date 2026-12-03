import { describe, expect, it } from 'vitest';

import { placeChoice, readLocationChoice, roomChoice } from './report-location';

const roomId = '30000000-0000-4000-8000-000000000001';

describe('report location choices', () => {
  it('reads a room choice', () => {
    expect(readLocationChoice(roomChoice(roomId))).toEqual({ room_id: roomId });
  });

  it('reads a place choice', () => {
    expect(readLocationChoice(placeChoice('pharmacy'))).toEqual({ place: 'pharmacy' });
  });

  it.each(['', 'pharmacy', 'roomx', 'places', 'gate:pharmacy', ':pharmacy', 'Room:abc'])(
    'reads "%s" as no location',
    (choice) => {
      expect(readLocationChoice(choice)).toEqual({});
    },
  );

  it('keeps everything after the first separator', () => {
    expect(readLocationChoice('place:a:b')).toEqual({ place: 'a:b' });
  });
});
