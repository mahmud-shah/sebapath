import type { StaffChecklistItem } from './staff-checklist-item';

export type StaffChecklistItemSaveResult =
  | Readonly<{
      status: 'saved';
      data: StaffChecklistItem;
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
        | 'checklist-item-not-found'
        | 'revision-limit'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
