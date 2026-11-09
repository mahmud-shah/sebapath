import type { StaffRoom } from './staff-room';

export type StaffRoomSaveResult =
  | Readonly<{
      status: 'saved';
      data: StaffRoom;
    }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'conflict'
        | 'slug-conflict'
        | 'hospital-not-found'
        | 'department-not-found'
        | 'room-not-found'
        | 'revision-limit'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
