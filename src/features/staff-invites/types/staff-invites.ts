import type { z } from 'zod';

import type {
  pendingStaffInviteSchema,
  staffInviteCreateSchema,
  staffInvitesQuerySchema,
  staffInviteRevokeSchema,
} from '../utils/staff-invite.schema';

export type StaffInviteCreate = z.infer<typeof staffInviteCreateSchema>;
export type StaffInvitesQuery = z.infer<typeof staffInvitesQuerySchema>;
export type StaffInviteRevoke = z.infer<typeof staffInviteRevokeSchema>;
export type PendingStaffInvite = z.infer<typeof pendingStaffInviteSchema>;

export type StaffSessionFailure =
  'signed-out' | 'mfa-required' | 'account-unavailable' | 'forbidden' | 'unavailable';

export type CreatedStaffInvite = Readonly<{
  inviteId: string;
  email: string;
  expiresAt: string;
  token: string;
}>;

export type StaffInviteCreateResult =
  | Readonly<{ status: 'created'; data: CreatedStaffInvite }>
  | Readonly<{
      status:
        | StaffSessionFailure
        | 'invalid'
        | 'hospital-not-found'
        | 'account-exists'
        | 'conflict'
        | 'outcome-unknown';
    }>;

export type StaffInvitesResult =
  | Readonly<{ status: 'resolved'; data: readonly PendingStaffInvite[] }>
  | Readonly<{ status: StaffSessionFailure | 'invalid' | 'hospital-not-found' }>;

export type StaffInviteRevokeResult = Readonly<{
  status: StaffSessionFailure | 'revoked' | 'invalid' | 'invite-not-found' | 'outcome-unknown';
}>;

export type OpenedStaffInvite = Readonly<{
  email: string;
  expiresAt: string;
  hospitalNameBn: string;
  hospitalNameEn: string;
}>;

export type StaffInviteOpenResult =
  | Readonly<{ status: 'opened'; data: OpenedStaffInvite }>
  | Readonly<{ status: 'invalid' | 'invite-unavailable' | 'unavailable' }>;

export type StaffInviteAcceptResult = Readonly<{
  status:
    | 'accepted'
    | 'invalid'
    | 'invite-unavailable'
    | 'account-exists'
    | 'weak-password'
    | 'unavailable'
    | 'outcome-unknown';
}>;

export type CreatedStaffInviteLink = Readonly<{
  inviteId: string;
  email: string;
  expiresAt: string;
  inviteUrl: string;
}>;

export type StaffInviteLinkResult =
  | Readonly<{ status: 'created'; data: CreatedStaffInviteLink }>
  | Readonly<{ status: Exclude<StaffInviteCreateResult['status'], 'created'> }>;
