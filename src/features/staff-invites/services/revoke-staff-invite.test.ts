import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { revokeStaffInvite } from './revoke-staff-invite';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const inviteId = 'c0000000-0000-4000-8000-00000000000a';
const input = { hospitalId, inviteId };

const getUser = vi.fn();
const abortSignal = vi.fn();
const rpc = vi.fn();

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: () => {},
};

describe('revokeStaffInvite', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: userId, is_anonymous: false } }, error: null });
    abortSignal.mockResolvedValue({ data: null, error: null });
    rpc.mockReturnValue({ abortSignal });
    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
  });

  it('revokes the invite with normalized IDs', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    await expect(
      revokeStaffInvite(cookies, {
        hospitalId: hospitalId.toUpperCase(),
        inviteId: inviteId.toUpperCase(),
      }),
    ).resolves.toEqual({ status: 'revoked' });
    expect(rpc).toHaveBeenCalledExactlyOnceWith('revoke_staff_invite', {
      p_hospital_id: hospitalId,
      p_invite_id: inviteId,
    });
    expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
  });

  it('rejects invalid input without a database call', async () => {
    await expect(revokeStaffInvite(cookies, { hospitalId })).resolves.toEqual({
      status: 'invalid',
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('stops when signed out', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(revokeStaffInvite(cookies, input)).resolves.toEqual({ status: 'signed-out' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['22023', 'INVALID_STAFF_INVITE', 'invalid'],
    ['22023', 'STAFF_INVITE_NOT_FOUND', 'invite-not-found'],
    ['P0001', 'STAFF_INVITE_NOT_FOUND', 'outcome-unknown'],
    ['XX000', 'Private detail', 'outcome-unknown'],
  ])('maps %s %s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue({ data: null, error: { code, message } });

    await expect(revokeStaffInvite(cookies, input)).resolves.toEqual({ status });
  });

  it('separates failures before and after the write', async () => {
    getUser.mockRejectedValue(new Error('offline'));
    await expect(revokeStaffInvite(cookies, input)).resolves.toEqual({ status: 'unavailable' });

    getUser.mockResolvedValue({ data: { user: { id: userId, is_anonymous: false } }, error: null });
    abortSignal.mockRejectedValue(new Error('timeout'));
    await expect(revokeStaffInvite(cookies, input)).resolves.toEqual({
      status: 'outcome-unknown',
    });
  });
});
