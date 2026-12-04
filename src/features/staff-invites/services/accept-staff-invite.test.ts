import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createServiceSupabaseClient } from '@/shared/lib/supabase/create-service-supabase-client';

import { hashInviteToken } from '../utils/invite-token';
import { acceptStaffInvite } from './accept-staff-invite';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-service-supabase-client', () => ({
  createServiceSupabaseClient: vi.fn(),
}));

const token = 'T'.repeat(43);
const password = 'correct horse battery';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const newUserId = '98000000-0000-4000-8000-0000000000ff';
const input = { token, password };

function opened() {
  return {
    invite_id: 'c0000000-0000-4000-8000-00000000000a',
    email: 'staff@example.org',
    expires_at: '2026-12-07T10:00:00.123456+00:00',
    hospital_id: hospitalId,
    hospital_name_bn: 'ঢাকা মেডিকেল',
    hospital_name_en: 'Dhaka Medical',
  };
}

type RpcResult = { data: unknown; error: { code: string; message: string } | null };

const rpcResults = new Map<string, () => Promise<RpcResult>>();
const rpc = vi.fn((name: string) => ({
  abortSignal: vi.fn(() => rpcResults.get(name)?.() ?? Promise.reject(new Error(name))),
}));
const createUser = vi.fn();
const deleteUser = vi.fn();

describe('acceptStaffInvite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpcResults.set('get_staff_invite_by_token', async () => ({ data: opened(), error: null }));
    rpcResults.set('complete_staff_invite', async () => ({ data: hospitalId, error: null }));
    createUser.mockResolvedValue({ data: { user: { id: newUserId } }, error: null });
    deleteUser.mockResolvedValue({ data: { user: null }, error: null });
    vi.mocked(createServiceSupabaseClient).mockReturnValue({
      rpc,
      auth: { admin: { createUser, deleteUser } },
    } as unknown as ReturnType<typeof createServiceSupabaseClient>);
  });

  it('creates the account for the invited email and completes the invite', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    await expect(acceptStaffInvite(input)).resolves.toEqual({ status: 'accepted' });

    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_invite_by_token', {
      p_token_hash: hashInviteToken(token),
    });
    expect(createUser).toHaveBeenCalledExactlyOnceWith({
      email: 'staff@example.org',
      password,
      email_confirm: true,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, 'complete_staff_invite', {
      p_token_hash: hashInviteToken(token),
      p_user_id: newUserId,
    });
    expect(timeout).toHaveBeenCalledTimes(2);
    expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'a malformed token', value: { token: 'short', password } },
    { name: 'a short password', value: { token, password: 'short' } },
    { name: 'an extra field', value: { ...input, email: 'other@example.org' } },
  ])('rejects $name without any call', async ({ value }) => {
    await expect(acceptStaffInvite(value)).resolves.toEqual({ status: 'invalid' });
    expect(createServiceSupabaseClient).not.toHaveBeenCalled();
  });

  it.each([
    ['22023', 'STAFF_INVITE_UNAVAILABLE', 'invite-unavailable'],
    ['P0001', 'STAFF_INVITE_UNAVAILABLE', 'unavailable'],
    ['XX000', 'Private detail', 'unavailable'],
  ])(
    'stops before creating an account when opening fails with %s %s',
    async (code, message, status) => {
      rpcResults.set('get_staff_invite_by_token', async () => ({
        data: null,
        error: { code, message },
      }));

      await expect(acceptStaffInvite(input)).resolves.toEqual({ status });
      expect(createUser).not.toHaveBeenCalled();
    },
  );

  it('stops when the opened invite is malformed', async () => {
    rpcResults.set('get_staff_invite_by_token', async () => ({
      data: { ...opened(), email: '' },
      error: null,
    }));

    await expect(acceptStaffInvite(input)).resolves.toEqual({ status: 'unavailable' });
    expect(createUser).not.toHaveBeenCalled();
  });

  it.each([
    ['email_exists', 'account-exists'],
    ['user_already_exists', 'account-exists'],
    ['weak_password', 'weak-password'],
    ['over_request_rate_limit', 'unavailable'],
    [undefined, 'unavailable'],
  ])('maps an account creation error %s to %s', async (code, status) => {
    createUser.mockResolvedValue({ data: { user: null }, error: { code, message: 'x' } });

    await expect(acceptStaffInvite(input)).resolves.toEqual({ status });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['22023', 'STAFF_INVITE_UNAVAILABLE', 'invite-unavailable'],
    ['22023', 'STAFF_INVITE_USER_MISMATCH', 'unavailable'],
    ['55000', 'ROLE_LOCK_UNAVAILABLE', 'unavailable'],
  ])('removes the new account when completing fails with %s %s', async (code, message, status) => {
    rpcResults.set('complete_staff_invite', async () => ({ data: null, error: { code, message } }));

    await expect(acceptStaffInvite(input)).resolves.toEqual({ status });
    expect(deleteUser).toHaveBeenCalledExactlyOnceWith(newUserId);
  });

  it('keeps the account when the completion outcome is unknown', async () => {
    rpcResults.set('complete_staff_invite', () => Promise.reject(new Error('timeout')));

    await expect(acceptStaffInvite(input)).resolves.toEqual({ status: 'outcome-unknown' });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('reports an unknown outcome when completion names another hospital', async () => {
    rpcResults.set('complete_staff_invite', async () => ({
      data: '10000000-0000-4000-8000-00000000000b',
      error: null,
    }));

    await expect(acceptStaffInvite(input)).resolves.toEqual({ status: 'outcome-unknown' });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('reports a failure before any account exists as unavailable', async () => {
    createUser.mockRejectedValue(new Error('network'));

    await expect(acceptStaffInvite(input)).resolves.toEqual({ status: 'unavailable' });
  });
});
