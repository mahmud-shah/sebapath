import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { createInviteToken, hashInviteToken } from '../utils/invite-token';
import { createStaffInvite } from './create-staff-invite';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

vi.mock('../utils/invite-token', () => ({
  createInviteToken: vi.fn(),
  hashInviteToken: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const inviteId = 'c0000000-0000-4000-8000-00000000000a';
const token = 'T'.repeat(43);
const tokenHash = `\\x${'ab'.repeat(32)}`;
const input = { hospitalId, email: 'staff@example.org' };

function created() {
  return {
    user_id: userId,
    invite_id: inviteId,
    email: 'staff@example.org',
    hospital_id: hospitalId,
    expires_at: '2026-12-07T10:00:00.123456+00:00',
  };
}

const getUser = vi.fn();
const abortSignal = vi.fn();
const rpc = vi.fn();

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: () => {},
};

describe('createStaffInvite', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(createInviteToken).mockReturnValue(token);
    vi.mocked(hashInviteToken).mockReturnValue(tokenHash);
    getUser.mockResolvedValue({ data: { user: { id: userId, is_anonymous: false } }, error: null });
    abortSignal.mockResolvedValue({ data: created(), error: null });
    rpc.mockReturnValue({ abortSignal });
    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
  });

  it('stores only the token hash and returns the token once', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    await expect(createStaffInvite(cookies, input)).resolves.toEqual({
      status: 'created',
      data: {
        inviteId,
        email: 'staff@example.org',
        expiresAt: '2026-12-07T10:00:00.123456+00:00',
        token,
      },
    });

    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(hashInviteToken).toHaveBeenCalledExactlyOnceWith(token);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('create_staff_invite', {
      p_email: 'staff@example.org',
      p_hospital_id: hospitalId,
      p_token_hash: tokenHash,
    });
    expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
  });

  it('normalizes the input before saving', async () => {
    await createStaffInvite(cookies, {
      hospitalId: hospitalId.toUpperCase(),
      email: ' Staff@Example.ORG ',
    });

    expect(rpc).toHaveBeenCalledWith('create_staff_invite', {
      p_email: 'staff@example.org',
      p_hospital_id: hospitalId,
      p_token_hash: tokenHash,
    });
  });

  it('rejects invalid input without a database call', async () => {
    await expect(createStaffInvite(cookies, { hospitalId, email: 'x' })).resolves.toEqual({
      status: 'invalid',
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: 'no session',
      result: { data: { user: null }, error: { name: 'AuthSessionMissingError' } },
      status: 'signed-out',
    },
    {
      name: 'an auth failure',
      result: { data: { user: null }, error: { name: 'AuthApiError' } },
      status: 'unavailable',
    },
    { name: 'no user', result: { data: { user: null }, error: null }, status: 'signed-out' },
    {
      name: 'an anonymous user',
      result: { data: { user: { id: userId, is_anonymous: true } }, error: null },
      status: 'signed-out',
    },
  ])('stops for $name', async ({ result, status }) => {
    getUser.mockResolvedValue(result);

    await expect(createStaffInvite(cookies, input)).resolves.toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_EMAIL', 'invalid'],
    ['22023', 'INVALID_STAFF_INVITE', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'STAFF_ACCOUNT_EXISTS', 'account-exists'],
    ['P0001', 'STAFF_INVITE_CONFLICT', 'conflict'],
    ['P0001', 'STAFF_ACCOUNT_EXISTS', 'outcome-unknown'],
    ['22023', 'STAFF_INVITE_CONFLICT', 'outcome-unknown'],
    ['XX000', 'Private detail', 'outcome-unknown'],
  ])('maps %s %s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue({ data: null, error: { code, message } });

    await expect(createStaffInvite(cookies, input)).resolves.toEqual({ status });
  });

  it.each([
    {
      name: 'another caller',
      data: { ...created(), user_id: '98000000-0000-4000-8000-00000000000b' },
    },
    {
      name: 'another hospital',
      data: { ...created(), hospital_id: '10000000-0000-4000-8000-00000000000b' },
    },
    { name: 'another email', data: { ...created(), email: 'other@example.org' } },
    { name: 'a malformed response', data: { ...created(), expires_at: 'soon' } },
  ])('reports an unknown outcome for $name', async ({ data }) => {
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(createStaffInvite(cookies, input)).resolves.toEqual({
      status: 'outcome-unknown',
    });
  });

  it('accepts a response with uppercase IDs', async () => {
    abortSignal.mockResolvedValue({
      data: { ...created(), user_id: userId.toUpperCase(), hospital_id: hospitalId.toUpperCase() },
      error: null,
    });

    await expect(createStaffInvite(cookies, input)).resolves.toMatchObject({ status: 'created' });
  });

  it('matches a session user ID given in uppercase', async () => {
    getUser.mockResolvedValue({
      data: { user: { id: userId.toUpperCase(), is_anonymous: false } },
      error: null,
    });

    await expect(createStaffInvite(cookies, input)).resolves.toMatchObject({ status: 'created' });
  });

  it('separates failures before and after the write', async () => {
    getUser.mockRejectedValue(new Error('offline'));
    await expect(createStaffInvite(cookies, input)).resolves.toEqual({ status: 'unavailable' });

    getUser.mockResolvedValue({ data: { user: { id: userId, is_anonymous: false } }, error: null });
    abortSignal.mockRejectedValue(new Error('timeout'));
    await expect(createStaffInvite(cookies, input)).resolves.toEqual({
      status: 'outcome-unknown',
    });
  });
});
