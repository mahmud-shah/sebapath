import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createStaffBrowserClient: vi.fn(),
  signInWithPassword: vi.fn(),
}));

vi.mock('@/shared/lib/supabase/create-staff-browser-client', () => ({
  createStaffBrowserClient: mocks.createStaffBrowserClient,
}));

import { signInStaff } from './sign-in-staff';

const credentials = {
  email: 'staff@example.com',
  password: ' example-password ',
};

function successfulResponse() {
  return {
    data: {
      user: {
        id: '99000000-0000-4000-8000-000000000001',
      },
      session: {
        access_token: 'synthetic-access-token',
        refresh_token: 'synthetic-refresh-token',
      },
    },
    error: null,
  };
}

describe('signInStaff', () => {
  beforeEach(() => {
    mocks.createStaffBrowserClient.mockReset();
    mocks.signInWithPassword.mockReset();

    mocks.createStaffBrowserClient.mockReturnValue({
      auth: {
        signInWithPassword: mocks.signInWithPassword,
      },
    });

    mocks.signInWithPassword.mockResolvedValue(successfulResponse());
  });

  it('trims the email while preserving the password exactly', async () => {
    const result = await signInStaff({
      email: '  staff@example.com  ',
      password: credentials.password,
    });

    expect(mocks.signInWithPassword).toHaveBeenCalledExactlyOnceWith(credentials);
    expect(result).toEqual({
      status: 'signed-in',
    });
  });

  it('does not return session tokens or user data', async () => {
    const result = await signInStaff(credentials);

    expect(result).toEqual({
      status: 'signed-in',
    });
    expect(JSON.stringify(result)).not.toContain('synthetic-access-token');
    expect(JSON.stringify(result)).not.toContain('synthetic-refresh-token');
    expect(JSON.stringify(result)).not.toContain(credentials.password);
  });

  it.each([
    { name: 'missing input', input: undefined },
    { name: 'null input', input: null },
    {
      name: 'invalid email',
      input: { ...credentials, email: 'not-an-email' },
    },
    {
      name: 'empty email',
      input: { ...credentials, email: '   ' },
    },
    {
      name: 'empty password',
      input: { ...credentials, password: '' },
    },
    {
      name: 'non-string password',
      input: { ...credentials, password: 123456 },
    },
    {
      name: 'unexpected role field',
      input: { ...credentials, role: 'super_admin' },
    },
  ])('rejects $name before creating a client', async ({ input }) => {
    expect(await signInStaff(input)).toEqual({
      status: 'error',
      kind: 'invalid-input',
    });

    expect(mocks.createStaffBrowserClient).not.toHaveBeenCalled();
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it.each(['Invalid login credentials', 'Email not confirmed', 'Account unavailable'])(
    'does not expose provider rejection details: %s',
    async (message) => {
      mocks.signInWithPassword.mockResolvedValue({
        data: { user: null, session: null },
        error: { status: 400, message },
      });

      expect(await signInStaff(credentials)).toEqual({
        status: 'error',
        kind: 'rejected',
      });

      expect(mocks.signInWithPassword).toHaveBeenCalledTimes(1);
    },
  );

  it('reports rate limiting without retrying', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 429, message: 'Too many requests' },
    });

    expect(await signInStaff(credentials)).toEqual({
      status: 'error',
      kind: 'rate-limited',
    });

    expect(mocks.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it('reports provider server failures as unavailable', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 503, message: 'Internal provider details' },
    });

    expect(await signInStaff(credentials)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });
  });

  it.each([
    { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' },
    { name: 'AuthRetryableFetchError', status: 502, message: 'Bad Gateway' },
    { name: 'AuthApiError', status: 0, message: 'Connection lost' },
  ])('reports an unreachable provider as unavailable: $name / $status', async (error) => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error,
    });

    expect(await signInStaff(credentials)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it('handles network failures without exposing their details', async () => {
    mocks.signInWithPassword.mockRejectedValue(new Error('Synthetic internal network details'));

    expect(await signInStaff(credentials)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it('handles client configuration failures', async () => {
    mocks.createStaffBrowserClient.mockImplementation(() => {
      throw new Error('STAFF_AUTH_CONFIGURATION_INVALID');
    });

    expect(await signInStaff(credentials)).toEqual({
      status: 'error',
      kind: 'unavailable',
    });

    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it.each(['user', 'session'] as const)(
    'does not report success when %s is missing',
    async (field) => {
      const response = successfulResponse();

      mocks.signInWithPassword.mockResolvedValue({
        ...response,
        data: {
          ...response.data,
          [field]: null,
        },
      });

      expect(await signInStaff(credentials)).toEqual({
        status: 'error',
        kind: 'unavailable',
      });
    },
  );

  it('treats an error as failure even when session data is present', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      ...successfulResponse(),
      error: { status: 400, message: 'Authentication rejected' },
    });

    expect(await signInStaff(credentials)).toEqual({
      status: 'error',
      kind: 'rejected',
    });
  });
});
