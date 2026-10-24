import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffBrowserClient } from './create-staff-browser-client';

const { browserClient, createBrowserClientMock } = vi.hoisted(() => {
  const browserClient = { auth: {} };

  return {
    browserClient,
    createBrowserClientMock: vi.fn(() => browserClient),
  };
});

vi.mock('@supabase/ssr', () => ({
  createBrowserClient: createBrowserClientMock,
}));

describe('createStaffBrowserClient', () => {
  beforeEach(() => {
    createBrowserClientMock.mockClear();

    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_browser_test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('creates the staff client using validated public configuration', () => {
    expect(createStaffBrowserClient()).toBe(browserClient);

    expect(createBrowserClientMock).toHaveBeenCalledExactlyOnceWith(
      'https://example.supabase.co',
      'sb_publishable_browser_test',
    );
  });

  it('does not pass the server secret to the browser client', () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_server_test');

    createStaffBrowserClient();

    expect(createBrowserClientMock).toHaveBeenCalledExactlyOnceWith(
      'https://example.supabase.co',
      'sb_publishable_browser_test',
    );
  });

  it.each([
    {
      name: 'missing URL',
      variable: 'NEXT_PUBLIC_SUPABASE_URL',
      value: undefined,
    },
    {
      name: 'insecure URL',
      variable: 'NEXT_PUBLIC_SUPABASE_URL',
      value: 'http://example.supabase.co',
    },
    {
      name: 'missing publishable key',
      variable: 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      value: undefined,
    },
    {
      name: 'secret key in the public-key variable',
      variable: 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      value: 'sb_secret_misconfigured_test',
    },
  ])('rejects $name before creating a client', ({ variable, value }) => {
    vi.stubEnv(variable, value);

    expect(() => createStaffBrowserClient()).toThrow('STAFF_AUTH_CONFIGURATION_INVALID');

    expect(createBrowserClientMock).not.toHaveBeenCalled();
  });

  it('does not include invalid configuration values in its error', () => {
    const invalidKey = 'sb_secret_do_not_disclose_test';

    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', invalidKey);

    let caught: unknown;

    try {
      createStaffBrowserClient();
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toBe('STAFF_AUTH_CONFIGURATION_INVALID');
    expect((caught as Error).message).not.toContain(invalidKey);
    expect(createBrowserClientMock).not.toHaveBeenCalled();
  });
});
