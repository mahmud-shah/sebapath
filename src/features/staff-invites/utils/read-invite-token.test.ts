import { describe, expect, it } from 'vitest';

import { readInviteToken } from './read-invite-token';

const token = 'Ab9_-'.repeat(8) + 'xyz';

describe('readInviteToken', () => {
  it('reads a token from the address fragment', () => {
    expect(readInviteToken(`#${token}`)).toBe(token);
    expect(readInviteToken(token)).toBe(token);
  });

  it.each(['', '#', '#abc', `#${token}x`, `#${token.slice(1)}=`, `##${token}`])(
    'rejects "%s"',
    (hash) => {
      expect(readInviteToken(hash)).toBeNull();
    },
  );
});
