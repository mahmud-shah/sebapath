// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadStaffMfaState } from '../services/load-staff-mfa-state';
import { subscribeStaffAuth } from '../services/subscribe-staff-auth';
import type { StaffAuthChange } from '../types/staff-auth-change';
import type { StaffMfaState } from '../types/staff-mfa-state';
import { useStaffAuthState } from './use-staff-auth-state';

vi.mock('../services/load-staff-mfa-state', () => ({
  loadStaffMfaState: vi.fn(),
}));

vi.mock('../services/subscribe-staff-auth', () => ({
  subscribeStaffAuth: vi.fn(),
}));

const loadMock = vi.mocked(loadStaffMfaState);
const subscribeMock = vi.mocked(subscribeStaffAuth);

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const factorId = '98000000-0000-4000-8000-000000000003';

const enrollmentRequired = {
  status: 'enrollment-required',
  userId,
} as const satisfies StaffMfaState;

const unfinishedEnrollment = {
  status: 'unfinished-enrollment',
  userId,
  factors: [{ id: factorId, friendlyName: 'Sebapath staff' }],
} as const satisfies StaffMfaState;

let listener: ((change: StaffAuthChange) => void) | undefined;
let unsubscribe = vi.fn<() => void>();

function emit(change: StaffAuthChange) {
  if (!listener) {
    throw new Error('TEST_LISTENER_MISSING');
  }

  act(() => {
    listener?.(change);
  });
}

function deferredState() {
  let resolve: (state: StaffMfaState) => void = () => {
    throw new Error('TEST_PROMISE_NOT_INITIALIZED');
  };

  const promise = new Promise<StaffMfaState>((complete) => {
    resolve = complete;
  });

  return { promise, resolve };
}

describe('useStaffAuthState', () => {
  beforeEach(() => {
    listener = undefined;
    unsubscribe = vi.fn<() => void>();

    loadMock.mockReset();
    subscribeMock.mockReset();

    loadMock.mockResolvedValue(enrollmentRequired);

    subscribeMock.mockImplementation((callback) => {
      listener = callback;
      return unsubscribe;
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('starts loading and publishes the detected MFA state', async () => {
    const { result } = renderHook(() => useStaffAuthState());

    expect(result.current.state).toEqual({ status: 'loading' });

    await waitFor(() => {
      expect(result.current.state).toEqual(enrollmentRequired);
    });

    expect(subscribeMock).toHaveBeenCalledTimes(1);
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('does not restore a pending result after sign-out', async () => {
    const pending = deferredState();
    loadMock.mockReturnValue(pending.promise);

    const { result } = renderHook(() => useStaffAuthState());

    await waitFor(() => {
      expect(loadMock).toHaveBeenCalledTimes(1);
    });

    emit({ event: 'SIGNED_OUT', userId: null });

    expect(result.current.state).toEqual({ status: 'signed-out' });

    await act(async () => {
      pending.resolve({ status: 'mfa-verified', userId });
    });

    expect(result.current.state).toEqual({ status: 'signed-out' });
  });

  it('discards the previous account response after an account change', async () => {
    const previous = deferredState();

    loadMock.mockReturnValueOnce(previous.promise).mockResolvedValueOnce({
      status: 'enrollment-required',
      userId: otherUserId,
    });

    const { result } = renderHook(() => useStaffAuthState());

    await waitFor(() => {
      expect(loadMock).toHaveBeenCalledTimes(1);
    });

    emit({ event: 'SIGNED_IN', userId: otherUserId });

    await waitFor(() => {
      expect(result.current.state).toEqual({
        status: 'enrollment-required',
        userId: otherUserId,
      });
    });

    await act(async () => {
      previous.resolve({ status: 'mfa-verified', userId });
    });

    expect(result.current.state).toEqual({
      status: 'enrollment-required',
      userId: otherUserId,
    });
  });

  it('rejects a result belonging to a different user than the event', async () => {
    const { result } = renderHook(() => useStaffAuthState());

    await waitFor(() => {
      expect(result.current.state).toEqual(enrollmentRequired);
    });

    loadMock.mockResolvedValueOnce({
      status: 'mfa-verified',
      userId,
    });

    emit({ event: 'SIGNED_IN', userId: otherUserId });

    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'unavailable' });
    });
  });

  it.each(['TOKEN_REFRESHED', 'SIGNED_IN'] as const)(
    'preserves active enrollment during a same-user %s event',
    async (event) => {
      const { result } = renderHook(() => useStaffAuthState());

      await waitFor(() => {
        expect(result.current.state).toEqual(enrollmentRequired);
      });

      const pending = deferredState();
      loadMock.mockReturnValueOnce(pending.promise);

      emit({ event, userId });

      expect(result.current.state).toEqual(enrollmentRequired);

      await act(async () => {
        pending.resolve(unfinishedEnrollment);
      });

      expect(result.current.state).toEqual(enrollmentRequired);
      expect(loadMock).toHaveBeenCalledTimes(2);
    },
  );

  it('publishes completed MFA verification', async () => {
    const { result } = renderHook(() => useStaffAuthState());

    await waitFor(() => {
      expect(result.current.state).toEqual(enrollmentRequired);
    });

    loadMock.mockResolvedValueOnce({ status: 'mfa-verified', userId });

    emit({ event: 'MFA_CHALLENGE_VERIFIED', userId });

    await waitFor(() => {
      expect(result.current.state).toEqual({
        status: 'mfa-verified',
        userId,
      });
    });
  });

  it('loads unfinished enrollment after an explicit reload', async () => {
    const { result } = renderHook(() => useStaffAuthState());

    await waitFor(() => {
      expect(result.current.state).toEqual(enrollmentRequired);
    });

    loadMock.mockResolvedValueOnce(unfinishedEnrollment);

    act(() => {
      result.current.reload();
    });

    expect(result.current.state).toEqual({ status: 'loading' });

    await waitFor(() => {
      expect(result.current.state).toEqual(unfinishedEnrollment);
    });

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(subscribeMock).toHaveBeenCalledTimes(2);
  });

  it('ignores a request from before an explicit reload', async () => {
    const previous = deferredState();

    loadMock.mockReturnValueOnce(previous.promise).mockResolvedValueOnce({ status: 'signed-out' });

    const { result } = renderHook(() => useStaffAuthState());

    await waitFor(() => {
      expect(loadMock).toHaveBeenCalledTimes(1);
    });

    act(() => {
      result.current.reload();
    });

    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'signed-out' });
    });

    await act(async () => {
      previous.resolve({ status: 'mfa-verified', userId });
    });

    expect(result.current.state).toEqual({ status: 'signed-out' });
  });

  it('shows unavailable when loading throws', async () => {
    loadMock.mockRejectedValueOnce(new Error('private diagnostic'));

    const { result } = renderHook(() => useStaffAuthState());

    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'unavailable' });
    });
  });

  it('can retry subscription setup after failure', async () => {
    subscribeMock.mockImplementationOnce(() => {
      throw new Error('SUBSCRIPTION_UNAVAILABLE');
    });

    const { result } = renderHook(() => useStaffAuthState());

    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'unavailable' });
    });

    expect(loadMock).not.toHaveBeenCalled();

    act(() => {
      result.current.reload();
    });

    await waitFor(() => {
      expect(result.current.state).toEqual(enrollmentRequired);
    });

    expect(subscribeMock).toHaveBeenCalledTimes(2);
  });

  it('unsubscribes and ignores late events after unmount', async () => {
    const pending = deferredState();
    loadMock.mockReturnValueOnce(pending.promise);

    const { unmount } = renderHook(() => useStaffAuthState());

    await waitFor(() => {
      expect(loadMock).toHaveBeenCalledTimes(1);
    });

    unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);

    emit({ event: 'SIGNED_IN', userId: otherUserId });

    await act(async () => {
      pending.resolve(enrollmentRequired);
    });

    expect(loadMock).toHaveBeenCalledTimes(1);
  });
});
