import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { removeUnfinishedStaffMfa } from './remove-unfinished-staff-mfa';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock('@/shared/lib/supabase/create-staff-browser-client', () => ({
  createStaffBrowserClient: () => ({
    auth: {
      getSession: mocks.getSession,
      getUser: mocks.getUser,
    },
  }),
}));

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const factorId = '98000000-0000-4000-8000-000000000003';

function makeToken(aal: string, sub = userId) {
  return `header.${btoa(JSON.stringify({ sub, aal }))}.signature`;
}

function userResponse(status = 'unverified', factorType = 'totp', id = userId) {
  return {
    data: {
      user: {
        id,
        is_anonymous: false,
        factors: [
          {
            id: factorId,
            factor_type: factorType,
            status,
          },
        ],
      },
    },
    error: null,
  };
}

describe('removeUnfinishedStaffMfa', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_synthetic_test');
    vi.stubGlobal('fetch', mocks.fetch);

    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: makeToken('aal1') } },
      error: null,
    });

    mocks.getUser.mockResolvedValue(userResponse());

    mocks.fetch.mockResolvedValue(Response.json({ id: factorId }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('removes only the selected unfinished factor using the captured token', async () => {
    const result = await removeUnfinishedStaffMfa({ userId, factorId });

    expect(result).toEqual({ status: 'removed' });
    expect(mocks.getUser).toHaveBeenCalledExactlyOnceWith(makeToken('aal1'));

    expect(mocks.fetch).toHaveBeenCalledExactlyOnceWith(
      new URL(`https://example.supabase.co/auth/v1/factors/${factorId}`),
      expect.objectContaining({
        method: 'DELETE',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        headers: {
          apikey: 'sb_publishable_synthetic_test',
          Authorization: `Bearer ${makeToken('aal1')}`,
        },
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it('rejects invalid input before accessing the session', async () => {
    expect(await removeUnfinishedStaffMfa({ userId, factorId: '../other' })).toEqual({
      status: 'error',
      kind: 'invalid-input',
    });

    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('rejects a missing session', async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
      status: 'error',
      kind: 'state-changed',
    });

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it.each([makeToken('aal2'), makeToken('aal1', otherUserId)])(
    'rejects an unsuitable captured token',
    async (token) => {
      mocks.getSession.mockResolvedValue({
        data: { session: { access_token: token } },
        error: null,
      });

      expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
        status: 'error',
        kind: 'state-changed',
      });

      expect(mocks.fetch).not.toHaveBeenCalled();
    },
  );

  it('rejects an account mismatch returned by Auth', async () => {
    mocks.getUser.mockResolvedValue(userResponse('unverified', 'totp', otherUserId));

    expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
      status: 'error',
      kind: 'state-changed',
    });

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['verified', 'totp'],
    ['unverified', 'phone'],
  ])('rejects a %s %s factor', async (status, factorType) => {
    mocks.getUser.mockResolvedValue(userResponse(status, factorType));

    expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
      status: 'error',
      kind: 'state-changed',
    });

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('does not remove an absent factor', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: userId, is_anonymous: false, factors: [] } },
      error: null,
    });

    expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
      status: 'error',
      kind: 'state-changed',
    });

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('keeps the original token when the stored session changes', async () => {
    mocks.getUser.mockImplementation(async () => {
      mocks.getSession.mockResolvedValue({
        data: { session: { access_token: makeToken('aal2') } },
        error: null,
      });

      return userResponse();
    });

    expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
      status: 'removed',
    });

    expect(mocks.getSession).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: `Bearer ${makeToken('aal1')}`,
        }),
      }),
    );
  });

  it.each([
    [403, 'state-changed'],
    [404, 'state-changed'],
    [429, 'rate-limited'],
    [503, 'unavailable'],
  ] as const)('handles HTTP %s without retrying removal', async (status, kind) => {
    mocks.fetch.mockResolvedValue(new Response(null, { status }));

    expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
      status: 'error',
      kind,
    });

    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('does not report success for a mismatched response', async () => {
    mocks.fetch.mockResolvedValue(Response.json({ id: otherUserId }));

    expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
  });

  it('handles network failure without exposing its details', async () => {
    mocks.fetch.mockRejectedValue(new Error('Sensitive internal detail'));

    expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('does not send a removal request when user validation fails', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'Unavailable' },
    });

    expect(await removeUnfinishedStaffMfa({ userId, factorId })).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
