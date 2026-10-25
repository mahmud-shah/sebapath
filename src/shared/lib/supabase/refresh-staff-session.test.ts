import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from './create-staff-server-client';
import { refreshStaffSession } from './refresh-staff-session';

vi.mock('server-only', () => ({}));

vi.mock('./create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

type CookieAdapter = Parameters<typeof createStaffServerClient>[0];

const createClientMock = vi.mocked(createStaffServerClient);

function installClient(run: (cookies: CookieAdapter) => Promise<void> = async () => {}) {
  const getClaims = vi.fn();

  createClientMock.mockImplementation((cookies) => {
    getClaims.mockImplementation(async () => {
      await run(cookies);

      return {
        data: null,
        error: null,
      };
    });

    return {
      auth: { getClaims },
    } as unknown as ReturnType<typeof createStaffServerClient>;
  });

  return getClaims;
}

function createRequest(cookie?: string) {
  return new NextRequest('https://sebapath.example/staff', {
    headers: cookie ? { cookie } : {},
  });
}

describe('refreshStaffSession', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('initializes authentication and prevents caching without cookie writes', async () => {
    const getClaims = installClient();

    const response = await refreshStaffSession(createRequest());

    expect(getClaims).toHaveBeenCalledTimes(1);
    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.get('Cache-Control')).toBe(
      'private, no-cache, no-store, must-revalidate, max-age=0',
    );
    expect(response.headers.get('Expires')).toBe('0');
    expect(response.headers.get('Pragma')).toBe('no-cache');
    expect(response.cookies.getAll()).toEqual([]);
  });

  it('provides incoming cookies to the client', async () => {
    let receivedCookies: Awaited<ReturnType<CookieAdapter['getAll']>> = [];

    installClient(async (cookies) => {
      receivedCookies = await cookies.getAll();
    });

    await refreshStaffSession(createRequest('session=existing-token'));

    expect(receivedCookies).toEqual([{ name: 'session', value: 'existing-token' }]);
  });

  it('forwards refreshed cookies upstream and returns their options to the browser', async () => {
    installClient(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'session',
            value: 'refreshed-token',
            options: {
              path: '/',
              secure: true,
              sameSite: 'lax',
              maxAge: 3600,
            },
          },
        ],
        {
          'Cache-Control': 'private, no-store',
          Expires: '0',
          Pragma: 'no-cache',
        },
      );
    });

    const request = createRequest('session=old-token; preference=bn');
    const response = await refreshStaffSession(request);

    expect(request.cookies.get('session')?.value).toBe('refreshed-token');
    expect(response.headers.get('x-middleware-request-cookie')).toContain(
      'session=refreshed-token',
    );
    expect(response.headers.get('x-middleware-request-cookie')).toContain('preference=bn');
    expect(response.cookies.get('session')).toMatchObject({
      name: 'session',
      value: 'refreshed-token',
      path: '/',
      secure: true,
      sameSite: 'lax',
      maxAge: 3600,
    });
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('preserves earlier writes and headers across multiple cookie batches', async () => {
    installClient(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'session.0',
            value: 'first-part',
            options: { path: '/' },
          },
        ],
        {
          'Cache-Control': 'private, no-store',
          Expires: '0',
          Pragma: 'no-cache',
        },
      );

      await cookies.setAll(
        [
          {
            name: 'session.1',
            value: 'second-part',
            options: { path: '/' },
          },
        ],
        {},
      );
    });

    const response = await refreshStaffSession(createRequest());

    expect(response.cookies.get('session.0')?.value).toBe('first-part');
    expect(response.cookies.get('session.1')?.value).toBe('second-part');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Expires')).toBe('0');
    expect(response.headers.get('Pragma')).toBe('no-cache');
  });

  it('preserves cookie deletion instructions', async () => {
    installClient(async (cookies) => {
      await cookies.setAll(
        [
          {
            name: 'session',
            value: '',
            options: {
              path: '/',
              maxAge: 0,
            },
          },
        ],
        {},
      );
    });

    const response = await refreshStaffSession(createRequest('session=expired-token'));

    expect(response.cookies.get('session')).toMatchObject({
      name: 'session',
      value: '',
      path: '/',
      maxAge: 0,
    });
  });

  it('does not leak cookies between requests', async () => {
    installClient(async (cookies) => {
      const incoming = await cookies.getAll();
      const value = incoming?.find((cookie) => cookie.name === 'session')?.value;

      await cookies.setAll(
        [
          {
            name: 'session',
            value: `${value}-refreshed`,
            options: { path: '/' },
          },
        ],
        {},
      );
    });

    const first = await refreshStaffSession(createRequest('session=first'));
    const second = await refreshStaffSession(createRequest('session=second'));

    expect(createClientMock).toHaveBeenCalledTimes(2);
    expect(first.cookies.get('session')?.value).toBe('first-refreshed');
    expect(second.cookies.get('session')?.value).toBe('second-refreshed');
  });

  it('propagates unexpected authentication failures', async () => {
    const failure = new Error('AUTH_UNAVAILABLE');

    installClient(async () => {
      throw failure;
    });

    await expect(refreshStaffSession(createRequest())).rejects.toBe(failure);
  });
});
