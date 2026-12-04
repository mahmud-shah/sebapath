import { createHash } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

import { createInviteToken, hashInviteToken } from './invite-token';
import { inviteTokenPattern } from './staff-invite.schema';

vi.mock('server-only', () => ({}));

describe('invite tokens', () => {
  it('creates 256-bit URL-safe tokens that match the accepted pattern', () => {
    const token = createInviteToken();

    expect(token).toMatch(inviteTokenPattern);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  });

  it('creates a different token each time', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => createInviteToken()));

    expect(tokens.size).toBe(50);
  });

  it('hashes a token as a PostgreSQL bytea hex literal of its SHA-256', () => {
    const token = 'A'.repeat(43);
    const expected = createHash('sha256').update(token).digest('hex');

    expect(hashInviteToken(token)).toBe(`\\x${expected}`);
    expect(hashInviteToken(token)).toMatch(/^\\x[0-9a-f]{64}$/);
  });

  it('gives different tokens different hashes', () => {
    expect(hashInviteToken('A'.repeat(43))).not.toBe(hashInviteToken(`${'A'.repeat(42)}B`));
  });
});
