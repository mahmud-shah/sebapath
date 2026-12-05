import { inviteTokenPattern } from './staff-invite.schema';

export function readInviteToken(hash: string): string | null {
  const token = hash.startsWith('#') ? hash.slice(1) : hash;

  return inviteTokenPattern.test(token) ? token : null;
}
