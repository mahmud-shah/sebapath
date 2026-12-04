import { describe, expect, it } from 'vitest';

import { staffInvitesConfig } from '@/shared/config/staff-invites';

import {
  createdStaffInviteSchema,
  openedStaffInviteSchema,
  staffInviteAcceptSchema,
  staffInviteCreateSchema,
  staffInviteOpenSchema,
  staffInviteRevokeSchema,
  staffInvitesQuerySchema,
  staffInvitesResponseSchema,
} from './staff-invite.schema';

const hospitalId = '10000000-0000-4000-8000-00000000000a';
const inviteId = 'c0000000-0000-4000-8000-00000000000a';
const userId = '98000000-0000-4000-8000-00000000000a';
const token = 'Ab9_-'.repeat(8) + 'xyz';
const timestamp = '2026-12-05T10:00:00.123456+00:00';

describe('staff invite schemas', () => {
  it('normalizes the hospital and email of a new invite', () => {
    expect(
      staffInviteCreateSchema.parse({
        hospitalId: hospitalId.toUpperCase(),
        email: '  Staff.Member@Example.ORG ',
      }),
    ).toEqual({ hospitalId, email: 'staff.member@example.org' });
  });

  it.each([
    '',
    'a@',
    '@b',
    'no-at.example.org',
    'two words@example.org',
    'a@b@c',
    `${'a'.repeat(315)}@b.org`,
  ])('rejects the email "%s"', (email) => {
    expect(staffInviteCreateSchema.safeParse({ hospitalId, email }).success).toBe(false);
  });

  it('accepts the shortest valid email', () => {
    expect(staffInviteCreateSchema.parse({ hospitalId, email: 'a@b' }).email).toBe('a@b');
  });

  it('rejects extra fields and bad IDs', () => {
    expect(
      staffInviteCreateSchema.safeParse({ hospitalId, email: 'a@b', role: 'super-admin' }).success,
    ).toBe(false);
    expect(staffInviteCreateSchema.safeParse({ hospitalId: 'x', email: 'a@b' }).success).toBe(
      false,
    );
    expect(staffInvitesQuerySchema.safeParse({ hospitalId: 'x' }).success).toBe(false);
    expect(staffInviteRevokeSchema.safeParse({ hospitalId, inviteId: 'x' }).success).toBe(false);
  });

  it('normalizes revoke IDs', () => {
    expect(
      staffInviteRevokeSchema.parse({
        hospitalId: hospitalId.toUpperCase(),
        inviteId: inviteId.toUpperCase(),
      }),
    ).toEqual({ hospitalId, inviteId });
  });

  it('accepts only 43-character URL-safe tokens', () => {
    expect(staffInviteOpenSchema.parse({ token })).toEqual({ token });

    for (const value of [token.slice(1), `${token}a`, `${token.slice(1)}=`, `${token.slice(1)}+`]) {
      expect(staffInviteOpenSchema.safeParse({ token: value }).success).toBe(false);
    }
  });

  it('accepts passwords from the minimum length to the byte limit', () => {
    const shortest = 'a'.repeat(staffInvitesConfig.passwordMinLength);
    const longest = 'a'.repeat(staffInvitesConfig.passwordMaxBytes);

    expect(staffInviteAcceptSchema.parse({ token, password: shortest }).password).toBe(shortest);
    expect(staffInviteAcceptSchema.parse({ token, password: longest }).password).toBe(longest);
  });

  it.each([
    { name: 'too short', password: 'a'.repeat(staffInvitesConfig.passwordMinLength - 1) },
    { name: 'over the byte limit', password: 'a'.repeat(staffInvitesConfig.passwordMaxBytes + 1) },
    { name: 'over the byte limit in Bangla', password: 'অ'.repeat(25) },
  ])('rejects a password that is $name', ({ password }) => {
    expect(staffInviteAcceptSchema.safeParse({ token, password }).success).toBe(false);
  });

  it('validates database responses', () => {
    expect(
      createdStaffInviteSchema.parse({
        user_id: userId.toUpperCase(),
        invite_id: inviteId,
        email: 'a@b',
        hospital_id: hospitalId,
        expires_at: timestamp,
      }).user_id,
    ).toBe(userId);

    expect(
      staffInvitesResponseSchema.safeParse({
        user_id: userId,
        hospital_id: hospitalId,
        invites: Array.from({ length: staffInvitesConfig.maxListedInvites + 1 }, () => ({
          invite_id: inviteId,
          email: 'a@b',
          created_at: timestamp,
          expires_at: timestamp,
          expired: false,
        })),
      }).success,
    ).toBe(false);

    expect(
      openedStaffInviteSchema.safeParse({
        invite_id: inviteId,
        email: 'a@b',
        expires_at: 'tomorrow',
        hospital_id: hospitalId,
        hospital_name_bn: 'ক',
        hospital_name_en: 'A',
      }).success,
    ).toBe(false);
  });
});
