import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createServiceSupabaseClient } from '@/shared/lib/supabase/create-service-supabase-client';

import { hashInviteToken } from '../utils/invite-token';
import { openStaffInvite } from './open-staff-invite';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-service-supabase-client', () => ({
  createServiceSupabaseClient: vi.fn(),
}));

const token = 'T'.repeat(43);

function opened() {
  return {
    invite_id: 'c0000000-0000-4000-8000-00000000000a',
    email: 'staff@example.org',
    expires_at: '2026-12-07T10:00:00.123456+00:00',
    hospital_id: '10000000-0000-4000-8000-00000000000a',
    hospital_name_bn: 'ঢাকা মেডিকেল',
    hospital_name_en: 'Dhaka Medical',
  };
}

const abortSignal = vi.fn();
const rpc = vi.fn();

describe('openStaffInvite', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    abortSignal.mockResolvedValue({ data: opened(), error: null });
    rpc.mockReturnValue({ abortSignal });
    vi.mocked(createServiceSupabaseClient).mockReturnValue({
      rpc,
    } as unknown as ReturnType<typeof createServiceSupabaseClient>);
  });

  it('reads the invite by the hash of its token', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    await expect(openStaffInvite({ token })).resolves.toEqual({
      status: 'opened',
      data: {
        email: 'staff@example.org',
        expiresAt: '2026-12-07T10:00:00.123456+00:00',
        hospitalNameBn: 'ঢাকা মেডিকেল',
        hospitalNameEn: 'Dhaka Medical',
      },
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_invite_by_token', {
      p_token_hash: hashInviteToken(token),
    });
    expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
  });

  it('rejects a malformed token without a database call', async () => {
    await expect(openStaffInvite({ token: 'short' })).resolves.toEqual({ status: 'invalid' });
    expect(createServiceSupabaseClient).not.toHaveBeenCalled();
  });

  it.each([
    ['22023', 'STAFF_INVITE_UNAVAILABLE', 'invite-unavailable'],
    ['P0001', 'STAFF_INVITE_UNAVAILABLE', 'unavailable'],
    ['22023', 'INVALID_STAFF_INVITE', 'unavailable'],
    ['XX000', 'Private detail', 'unavailable'],
  ])('maps %s %s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue({ data: null, error: { code, message } });

    await expect(openStaffInvite({ token })).resolves.toEqual({ status });
  });

  it('rejects a malformed response', async () => {
    abortSignal.mockResolvedValue({ data: { ...opened(), hospital_name_bn: '' }, error: null });

    await expect(openStaffInvite({ token })).resolves.toEqual({ status: 'unavailable' });
  });

  it('reports a thrown failure as unavailable', async () => {
    abortSignal.mockRejectedValue(new Error('timeout'));

    await expect(openStaffInvite({ token })).resolves.toEqual({ status: 'unavailable' });
  });
});
