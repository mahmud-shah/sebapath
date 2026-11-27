import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { findStaffUser } from './find-staff-user';

vi.mock('server-only', () => ({}));
vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);
const getUser = vi.fn();
const abortSignal = vi.fn();
const rpc = vi.fn(() => ({ abortSignal }));
const cookies = { getAll: vi.fn(() => []), setAll: vi.fn() };

const userId = '98000000-0000-4000-8000-00000000000a';
const foundId = '98000000-0000-4000-8000-00000000000b';

function failure(code: string, message: string) {
  return { data: null, error: { code, message } };
}

describe('findStaffUser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createClient.mockReset();
    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
    getUser.mockResolvedValue({
      data: { user: { id: userId, is_anonymous: false } },
      error: null,
    });
    abortSignal.mockResolvedValue({
      data: { email: 'admin@example.com', user_id: foundId },
      error: null,
    });
  });

  it('looks up the normalized email with one session client', async () => {
    await expect(findStaffUser(cookies, { email: ' Admin@Example.com ' })).resolves.toEqual({
      status: 'resolved',
      data: { email: 'admin@example.com', user_id: foundId },
    });
    expect(createClient).toHaveBeenCalledExactlyOnceWith(cookies);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('find_staff_user_by_email', {
      p_email: 'admin@example.com',
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('reports a missing account as a resolved null user', async () => {
    abortSignal.mockResolvedValue({
      data: { email: 'admin@example.com', user_id: null },
      error: null,
    });
    await expect(findStaffUser(cookies, { email: 'admin@example.com' })).resolves.toEqual({
      status: 'resolved',
      data: { email: 'admin@example.com', user_id: null },
    });
  });

  it.each([null, {}, { email: 'no-at' }, { email: 'a@b.c', hospitalId: 'x' }])(
    'rejects invalid input %j before creating a client',
    async (input) => {
      await expect(findStaffUser(cookies, input)).resolves.toEqual({ status: 'invalid' });
      expect(createClient).not.toHaveBeenCalled();
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      await expect(findStaffUser(cookies, { email: 'admin@example.com' })).resolves.toEqual({
        status: 'signed-out',
      });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles authentication error %s', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    await expect(findStaffUser(cookies, { email: 'admin@example.com' })).resolves.toEqual({
      status,
    });
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_EMAIL', 'invalid'],
    ['22023', 'STAFF_EMAIL_AMBIGUOUS', 'ambiguous'],
    ['42501', 'STAFF_EMAIL_AMBIGUOUS', 'unavailable'],
    ['22023', 'SUPER_ADMIN_REQUIRED', 'unavailable'],
    ['P0001', 'INVALID_EMAIL', 'unavailable'],
    ['XX000', 'Private detail', 'unavailable'],
  ])('maps database error %s/%s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue(failure(code, message));
    await expect(findStaffUser(cookies, { email: 'admin@example.com' })).resolves.toEqual({
      status,
    });
  });

  it.each([
    { email: 'other@example.com', user_id: foundId },
    { email: 'admin@example.com', user_id: 'x' },
    { email: 'admin@example.com' },
    { email: 'admin@example.com', user_id: foundId, extra: true },
    null,
  ])('rejects a mismatched or malformed response', async (data) => {
    abortSignal.mockResolvedValue({ data, error: null });
    await expect(findStaffUser(cookies, { email: 'admin@example.com' })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('reports a thrown database call as unavailable', async () => {
    abortSignal.mockRejectedValue(new Error('Network detail'));
    await expect(findStaffUser(cookies, { email: 'admin@example.com' })).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
