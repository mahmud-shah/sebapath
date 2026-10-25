import type { AuthChangeEvent } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { subscribeStaffAuth } from './subscribe-staff-auth';

type TestSession = {
  user: {
    id: string;
    is_anonymous?: boolean;
  };
  access_token: string;
  refresh_token: string;
};

type AuthCallback = (event: AuthChangeEvent, session: TestSession | null) => void;

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
}));

vi.mock('@/shared/lib/supabase/create-staff-browser-client', () => ({
  createStaffBrowserClient: mocks.createClient,
}));

const userId = '98000000-0000-4000-8000-000000000001';

const session: TestSession = {
  user: {
    id: userId,
    is_anonymous: false,
  },
  access_token: 'synthetic-access-token',
  refresh_token: 'synthetic-refresh-token',
};

let authCallback: AuthCallback | undefined;

function emit(event: AuthChangeEvent, value: TestSession | null) {
  if (!authCallback) {
    throw new Error('TEST_SUBSCRIPTION_MISSING');
  }

  authCallback(event, value);
}

describe('subscribeStaffAuth', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    authCallback = undefined;

    mocks.createClient.mockReset();
    mocks.onAuthStateChange.mockReset();
    mocks.unsubscribe.mockReset();

    mocks.onAuthStateChange.mockImplementation((callback: AuthCallback) => {
      authCallback = callback;

      return {
        data: {
          subscription: {
            unsubscribe: mocks.unsubscribe,
          },
        },
      };
    });

    mocks.createClient.mockReturnValue({
      auth: {
        onAuthStateChange: mocks.onAuthStateChange,
      },
    });
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('defers notifications and exposes only the event and user ID', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeStaffAuth(listener);

    emit('INITIAL_SESSION', session);

    expect(listener).not.toHaveBeenCalled();

    vi.runAllTimers();

    expect(listener).toHaveBeenCalledExactlyOnceWith({
      event: 'INITIAL_SESSION',
      userId,
    });

    const notification = listener.mock.calls[0]?.[0];

    expect(notification).not.toHaveProperty('access_token');
    expect(notification).not.toHaveProperty('refresh_token');
    expect(notification).not.toHaveProperty('session');

    unsubscribe();
  });

  it('preserves the order of sign-in and sign-out events', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeStaffAuth(listener);

    emit('SIGNED_IN', session);
    emit('SIGNED_OUT', null);

    vi.runAllTimers();

    expect(listener.mock.calls).toEqual([
      [{ event: 'SIGNED_IN', userId }],
      [{ event: 'SIGNED_OUT', userId: null }],
    ]);

    unsubscribe();
  });

  it('reports a missing session without a user ID', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeStaffAuth(listener);

    emit('INITIAL_SESSION', null);
    vi.runAllTimers();

    expect(listener).toHaveBeenCalledExactlyOnceWith({
      event: 'INITIAL_SESSION',
      userId: null,
    });

    unsubscribe();
  });

  it('does not identify an anonymous session as a staff user', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeStaffAuth(listener);

    emit('SIGNED_IN', {
      ...session,
      user: {
        id: userId,
        is_anonymous: true,
      },
    });

    vi.runAllTimers();

    expect(listener).toHaveBeenCalledExactlyOnceWith({
      event: 'SIGNED_IN',
      userId: null,
    });

    unsubscribe();
  });

  it('treats sign-out as having no user even if a session is supplied', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeStaffAuth(listener);

    emit('SIGNED_OUT', session);
    vi.runAllTimers();

    expect(listener).toHaveBeenCalledExactlyOnceWith({
      event: 'SIGNED_OUT',
      userId: null,
    });

    unsubscribe();
  });

  it('forwards token-refresh and MFA events without including tokens', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeStaffAuth(listener);

    emit('TOKEN_REFRESHED', session);
    emit('MFA_CHALLENGE_VERIFIED', session);

    vi.runAllTimers();

    expect(listener.mock.calls).toEqual([
      [{ event: 'TOKEN_REFRESHED', userId }],
      [{ event: 'MFA_CHALLENGE_VERIFIED', userId }],
    ]);

    unsubscribe();
  });

  it('cancels queued notifications and ignores events after cleanup', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeStaffAuth(listener);

    emit('SIGNED_IN', session);

    unsubscribe();
    unsubscribe();

    emit('SIGNED_OUT', null);
    vi.runAllTimers();

    expect(listener).not.toHaveBeenCalled();
    expect(mocks.unsubscribe).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('propagates client initialization failure', () => {
    mocks.createClient.mockImplementation(() => {
      throw new Error('CLIENT_UNAVAILABLE');
    });

    expect(() => subscribeStaffAuth(vi.fn())).toThrow('CLIENT_UNAVAILABLE');
    expect(mocks.onAuthStateChange).not.toHaveBeenCalled();
  });

  it('propagates subscription setup failure', () => {
    mocks.onAuthStateChange.mockImplementation(() => {
      throw new Error('SUBSCRIPTION_UNAVAILABLE');
    });

    expect(() => subscribeStaffAuth(vi.fn())).toThrow('SUBSCRIPTION_UNAVAILABLE');
  });
});
