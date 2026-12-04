import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { loadStaffInvites } from './load-staff-invites';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const invite = {
  invite_id: 'c0000000-0000-4000-8000-00000000000a',
  email: 'staff@example.org',
  created_at: '2026-12-05T10:00:00.123456+00:00',
  expires_at: '2026-12-07T10:00:00.123456+00:00',
  expired: false,
};

function response() {
  return { user_id: userId, hospital_id: hospitalId, invites: [{ ...invite }] };
}

const getUser = vi.fn();
const abortSignal = vi.fn();
const rpc = vi.fn();

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: () => {},
};

describe('loadStaffInvites', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: userId, is_anonymous: false } }, error: null });
    abortSignal.mockResolvedValue({ data: response(), error: null });
    rpc.mockReturnValue({ abortSignal });
    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
  });

  it('returns the validated pending invites', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    await expect(
      loadStaffInvites(cookies, { hospitalId: hospitalId.toUpperCase() }),
    ).resolves.toEqual({
      status: 'resolved',
      data: [invite],
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_staff_invites', { p_hospital_id: hospitalId });
    expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
  });

  it('rejects an invalid query without a database call', async () => {
    await expect(loadStaffInvites(cookies, { hospitalId: 'x' })).resolves.toEqual({
      status: 'invalid',
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('stops when signed out', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name: 'AuthSessionMissingError' } });

    await expect(loadStaffInvites(cookies, { hospitalId })).resolves.toEqual({
      status: 'signed-out',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'SUPER_ADMIN_REQUIRED', 'forbidden'],
    ['22023', 'INVALID_HOSPITAL_ID', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['P0001', 'HOSPITAL_NOT_FOUND', 'unavailable'],
    ['XX000', 'Private detail', 'unavailable'],
  ])('maps %s %s to %s', async (code, message, status) => {
    abortSignal.mockResolvedValue({ data: null, error: { code, message } });

    await expect(loadStaffInvites(cookies, { hospitalId })).resolves.toEqual({ status });
  });

  it.each([
    {
      name: 'another caller',
      data: { ...response(), user_id: '98000000-0000-4000-8000-00000000000b' },
    },
    {
      name: 'another hospital',
      data: { ...response(), hospital_id: '10000000-0000-4000-8000-00000000000b' },
    },
    {
      name: 'a malformed invite',
      data: { ...response(), invites: [{ ...invite, expired: 'no' }] },
    },
  ])('rejects a response from $name', async ({ data }) => {
    abortSignal.mockResolvedValue({ data, error: null });

    await expect(loadStaffInvites(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('reports a thrown failure as unavailable', async () => {
    abortSignal.mockRejectedValue(new Error('timeout'));

    await expect(loadStaffInvites(cookies, { hospitalId })).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
