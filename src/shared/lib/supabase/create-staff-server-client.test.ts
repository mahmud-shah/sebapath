import type { CookieMethodsServer } from '@supabase/ssr';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  getSupabaseEnvironment: vi.fn(),
}));

vi.mock('server-only', () => ({}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: mocks.createServerClient,
}));

vi.mock('@/shared/config/get-supabase-environment', () => ({
  getSupabaseEnvironment: mocks.getSupabaseEnvironment,
}));

import { createStaffServerClient } from './create-staff-server-client';

type WritableCookies = {
  getAll: CookieMethodsServer['getAll'];
  setAll: NonNullable<CookieMethodsServer['setAll']>;
};

function createCookieAdapter(): WritableCookies {
  return {
    getAll: vi.fn(() => []),
    setAll: vi.fn(),
  };
}

function getConfiguredCookies(callIndex = 0): WritableCookies {
  const options = mocks.createServerClient.mock.calls[callIndex]?.[2] as
    { cookies: WritableCookies } | undefined;

  if (!options) {
    throw new Error('Expected server client cookie configuration.');
  }

  return options.cookies;
}

describe('createStaffServerClient', () => {
  beforeEach(() => {
    mocks.createServerClient.mockReset();
    mocks.getSupabaseEnvironment.mockReset();

    mocks.getSupabaseEnvironment.mockReturnValue({
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    });

    mocks.createServerClient.mockImplementation(() => ({
      auth: {},
    }));
  });

  it('uses the validated project URL and publishable key', () => {
    const cookies = createCookieAdapter();
    const client = createStaffServerClient(cookies);

    expect(mocks.getSupabaseEnvironment).toHaveBeenCalledTimes(1);
    expect(mocks.createServerClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'sb_publishable_test',
      {
        cookies: {
          getAll: expect.any(Function),
          setAll: expect.any(Function),
        },
      },
    );
    expect(client).toBe(mocks.createServerClient.mock.results[0]?.value);
  });

  it('keeps clients and cookie adapters separate between requests', async () => {
    const firstCookies = createCookieAdapter();
    const secondCookies = createCookieAdapter();

    firstCookies.getAll = vi.fn(() => [{ name: 'session', value: 'first-request' }]);
    secondCookies.getAll = vi.fn(() => [{ name: 'session', value: 'second-request' }]);

    const firstClient = createStaffServerClient(firstCookies);
    const secondClient = createStaffServerClient(secondCookies);

    expect(firstClient).not.toBe(secondClient);
    expect(mocks.createServerClient).toHaveBeenCalledTimes(2);
    expect(mocks.getSupabaseEnvironment).toHaveBeenCalledTimes(2);

    expect(await getConfiguredCookies(0).getAll()).toEqual([
      { name: 'session', value: 'first-request' },
    ]);
    expect(await getConfiguredCookies(1).getAll()).toEqual([
      { name: 'session', value: 'second-request' },
    ]);

    await getConfiguredCookies(0).setAll([], {});

    expect(firstCookies.setAll).toHaveBeenCalledTimes(1);
    expect(secondCookies.setAll).not.toHaveBeenCalled();
  });

  it('forwards cookie options, removals, and response headers unchanged', async () => {
    const cookies = createCookieAdapter();
    createStaffServerClient(cookies);

    const values: Parameters<WritableCookies['setAll']>[0] = [
      {
        name: 'session.0',
        value: 'updated-token',
        options: {
          path: '/',
          secure: true,
          sameSite: 'lax',
          maxAge: 3600,
        },
      },
      {
        name: 'session.1',
        value: '',
        options: {
          path: '/',
          maxAge: 0,
        },
      },
    ];

    const headers = {
      'Cache-Control': 'private, no-cache, no-store, must-revalidate, max-age=0',
      Expires: '0',
      Pragma: 'no-cache',
    };

    await getConfiguredCookies().setAll(values, headers);

    expect(cookies.setAll).toHaveBeenCalledWith(values, headers);
  });

  it('forwards subsequent writes even when no new headers are supplied', async () => {
    const cookies = createCookieAdapter();
    createStaffServerClient(cookies);

    const configured = getConfiguredCookies();

    await configured.setAll([], {
      'Cache-Control': 'private, no-store',
    });
    await configured.setAll([], {});

    expect(cookies.setAll).toHaveBeenCalledTimes(2);
    expect(cookies.setAll).toHaveBeenNthCalledWith(2, [], {});
  });

  it('propagates asynchronous cookie write failures', async () => {
    const failure = new Error('COOKIE_WRITE_FAILED');
    const cookies = createCookieAdapter();

    cookies.setAll = vi.fn().mockRejectedValue(failure);
    createStaffServerClient(cookies);

    await expect(getConfiguredCookies().setAll([], {})).rejects.toBe(failure);
  });

  it('propagates synchronous cookie write failures', () => {
    const failure = new Error('COOKIE_WRITE_FAILED');
    const cookies = createCookieAdapter();

    cookies.setAll = vi.fn(() => {
      throw failure;
    });

    createStaffServerClient(cookies);

    expect(() => getConfiguredCookies().setAll([], {})).toThrow(failure);
  });

  it('does not create a client when environment validation fails', () => {
    const failure = new Error('Invalid Supabase configuration.');

    mocks.getSupabaseEnvironment.mockImplementation(() => {
      throw failure;
    });

    expect(() => createStaffServerClient(createCookieAdapter())).toThrow(failure);
    expect(mocks.createServerClient).not.toHaveBeenCalled();
  });
});
