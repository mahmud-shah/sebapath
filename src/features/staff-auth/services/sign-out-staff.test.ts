import { beforeEach, describe, expect, it, vi } from 'vitest';

import { signOutStaff } from './sign-out-staff';

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/shared/lib/supabase/create-staff-browser-client', () => ({
  createStaffBrowserClient: mocks.createClient,
}));

describe('signOutStaff', () => {
  beforeEach(() => {
    mocks.createClient.mockReset();
    mocks.signOut.mockReset();

    mocks.createClient.mockReturnValue({
      auth: {
        signOut: mocks.signOut,
      },
    });

    mocks.signOut.mockResolvedValue({ error: null });
  });

  it('explicitly signs out only the current session', async () => {
    const result = await signOutStaff();

    expect(result).toEqual({ status: 'signed-out' });
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.signOut).toHaveBeenCalledExactlyOnceWith({
      scope: 'local',
    });
  });

  it.each([
    { status: 429, message: 'private rate-limit diagnostic' },
    { status: 500, message: 'private server diagnostic' },
    { status: 403, message: 'private authorization diagnostic' },
  ])('returns a safe failure for status $status', async (error) => {
    mocks.signOut.mockResolvedValue({ error });

    const result = await signOutStaff();

    expect(result).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
    expect(JSON.stringify(result)).not.toContain(error.message);
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('handles a rejected sign-out request without retrying', async () => {
    mocks.signOut.mockRejectedValue(new Error('private network diagnostic'));

    const result = await signOutStaff();

    expect(result).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('handles client initialization failure', async () => {
    mocks.createClient.mockImplementation(() => {
      throw new Error('private configuration diagnostic');
    });

    const result = await signOutStaff();

    expect(result).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
    expect(mocks.signOut).not.toHaveBeenCalled();
  });
});
