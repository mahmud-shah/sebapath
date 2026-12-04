import 'server-only';

import { createHash, randomBytes } from 'node:crypto';

import { staffInvitesConfig } from '@/shared/config/staff-invites';

export function createInviteToken(): string {
  return randomBytes(staffInvitesConfig.tokenBytes).toString('base64url');
}

export function hashInviteToken(token: string): string {
  return `\\x${createHash('sha256').update(token, 'utf8').digest('hex')}`;
}
