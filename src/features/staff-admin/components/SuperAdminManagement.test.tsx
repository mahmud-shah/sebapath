// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchSuperAdminMembership } from '../services/fetch-super-admin-membership';
import { sendSuperAdminChange } from '../services/send-super-admin-change';
import type { SuperAdminMembershipResult } from '../types/super-admin-membership-result';
import { SuperAdminManagement } from './SuperAdminManagement';

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({ locale: 'en' }),
}));

vi.mock('../services/fetch-super-admin-membership', () => ({
  fetchSuperAdminMembership: vi.fn(),
}));

vi.mock('../services/send-super-admin-change', () => ({
  sendSuperAdminChange: vi.fn(),
}));

const lookup = vi.mocked(fetchSuperAdminMembership);
const save = vi.mocked(sendSuperAdminChange);
const currentUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function prepare(target = userId, signedInId = currentUserId) {
  const onCheckState = vi.fn();
  render(<SuperAdminManagement userId={signedInId} onCheckState={onCheckState} />);
  fireEvent.change(screen.getByLabelText('Staff user ID'), { target: { value: target } });
  return { user: userEvent.setup(), onCheckState };
}

function button(name: string) {
  return screen.getByRole('button', { name });
}

function resolve(membership: { is_active: boolean; revision: number } | null, id = userId) {
  lookup.mockResolvedValue({ status: 'resolved', data: { user_id: id, membership } });
}

describe('super administrator management', () => {
  beforeEach(() => {
    lookup.mockReset();
    save.mockReset();
  });

  afterEach(cleanup);

  it.each([
    [null, 'not a super administrator', true, null, 'Grant super admin access', 'Confirm grant'],
    [
      { is_active: false, revision: 4 },
      'inactive super administrator access',
      true,
      4,
      'Grant super admin access',
      'Confirm grant',
    ],
    [
      { is_active: true, revision: 0 },
      'an active super administrator',
      false,
      0,
      'Revoke super admin access',
      'Confirm revocation',
    ],
  ] as const)(
    'confirms the change for membership %j',
    async (membership, status, isActive, expectedRevision, action, confirm) => {
      resolve(membership);
      save.mockResolvedValue({ status: 'saved', revision: (expectedRevision ?? -1) + 1 });

      const { user, onCheckState } = prepare();
      await user.click(button('Look up super admin status'));
      expect(screen.getByText(new RegExp(status))).toBeDefined();
      await user.click(button(action));
      expect(screen.getByText(userId)).toBeDefined();
      expect(screen.queryByText(/your own account/)).toBeNull();

      await user.click(button('Cancel'));
      expect(save).not.toHaveBeenCalled();

      await user.click(button(action));
      await user.click(button(confirm));
      expect(save).toHaveBeenCalledExactlyOnceWith(
        { userId, isActive, expectedRevision },
        expect.any(AbortSignal),
      );
      expect(await screen.findByText(/Change saved/)).toBeDefined();
      expect(screen.queryByRole('button', { name: action })).toBeNull();
      expect(onCheckState).not.toHaveBeenCalled();
    },
  );

  it('sends the trimmed user ID to the lookup', async () => {
    resolve(null);
    const { user } = prepare(` ${userId.toUpperCase()} `);

    await user.click(button('Look up super admin status'));
    expect(lookup).toHaveBeenCalledExactlyOnceWith({ userId }, expect.any(AbortSignal));
  });

  it('rejects an incomplete user ID without a lookup', async () => {
    const { user } = prepare('bbbbbbbb');

    await user.click(button('Look up super admin status'));
    expect(screen.getByText('Enter the full UUID of the staff user.')).toBeDefined();
    expect(lookup).not.toHaveBeenCalled();
  });

  it('warns before revoking the signed-in account and rechecks access after', async () => {
    resolve({ is_active: true, revision: 2 }, currentUserId);
    save.mockResolvedValue({ status: 'saved', revision: 3 });
    const { user, onCheckState } = prepare(currentUserId, currentUserId.toUpperCase());

    await user.click(button('Look up super admin status'));
    await user.click(button('Revoke super admin access'));
    expect(screen.getByText(/your own account/)).toBeDefined();

    await user.click(button('Confirm revocation'));
    expect(await screen.findByText(/Change saved/)).toBeDefined();
    expect(onCheckState).toHaveBeenCalledOnce();
  });

  it('ignores a save that finishes after the form was closed', async () => {
    resolve({ is_active: true, revision: 2 }, currentUserId);
    let finish!: (result: Awaited<ReturnType<typeof sendSuperAdminChange>>) => void;
    save.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { user, onCheckState } = prepare(currentUserId);

    await user.click(button('Look up super admin status'));
    await user.click(button('Revoke super admin access'));
    await user.click(button('Confirm revocation'));
    cleanup();
    expect(save.mock.calls[0]?.[1]?.aborted).toBe(true);

    await act(async () => {
      finish({ status: 'saved', revision: 3 });
    });
    expect(onCheckState).not.toHaveBeenCalled();
  });

  it('does not warn when granting the signed-in account again', async () => {
    resolve({ is_active: false, revision: 2 }, currentUserId);
    save.mockResolvedValue({ status: 'saved', revision: 3 });
    const { user, onCheckState } = prepare(currentUserId);

    await user.click(button('Look up super admin status'));
    await user.click(button('Grant super admin access'));
    expect(screen.queryByText(/your own account/)).toBeNull();

    await user.click(button('Confirm grant'));
    expect(await screen.findByText(/Change saved/)).toBeDefined();
    expect(onCheckState).not.toHaveBeenCalled();
  });

  it.each([
    ['conflict', /changed since/],
    ['outcome-unknown', /may have been saved/],
    ['last-super-admin', /only active super administrator/],
    ['membership-not-found', /no longer a super administrator/],
    ['user-not-found', /No staff account exists/],
    ['invalid', /full UUID/],
    ['unavailable', /Could not complete/],
  ] as const)('requires a new lookup after %s', async (status, message) => {
    resolve({ is_active: true, revision: 1 });
    save.mockResolvedValue({ status });
    const { user, onCheckState } = prepare();

    await user.click(button('Look up super admin status'));
    await user.click(button('Revoke super admin access'));
    await user.click(button('Confirm revocation'));

    expect(await screen.findByText(message)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Confirm revocation' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Revoke super admin access' })).toBeNull();
    expect(save).toHaveBeenCalledOnce();
    expect(lookup).toHaveBeenCalledOnce();
    expect(onCheckState).not.toHaveBeenCalled();
  });

  it('treats a thrown save as an unknown outcome', async () => {
    resolve(null);
    save.mockRejectedValue(new Error('NETWORK_FAILURE'));
    const { user } = prepare();

    await user.click(button('Look up super admin status'));
    await user.click(button('Grant super admin access'));
    await user.click(button('Confirm grant'));

    expect(await screen.findByText(/may have been saved/)).toBeDefined();
  });

  it('ignores a lookup that finishes after the user ID was edited', async () => {
    let finish!: (result: SuperAdminMembershipResult) => void;
    lookup.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { user } = prepare();

    await user.click(button('Look up super admin status'));
    await user.clear(screen.getByLabelText('Staff user ID'));
    expect(lookup.mock.calls[0]?.[1]?.aborted).toBe(true);

    await act(async () => {
      finish({ status: 'resolved', data: { user_id: userId, membership: null } });
    });
    expect(screen.queryByRole('button', { name: 'Grant super admin access' })).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'requests a fresh staff access check after a %s lookup',
    async (status) => {
      lookup.mockResolvedValue({ status });
      const { user, onCheckState } = prepare();

      await user.click(button('Look up super admin status'));
      expect(onCheckState).toHaveBeenCalledOnce();
      expect(save).not.toHaveBeenCalled();
    },
  );

  it('requests a fresh staff access check when a save is refused for access', async () => {
    resolve(null);
    save.mockResolvedValue({ status: 'forbidden' });
    const { user, onCheckState } = prepare();

    await user.click(button('Look up super admin status'));
    await user.click(button('Grant super admin access'));
    await user.click(button('Confirm grant'));

    expect(onCheckState).toHaveBeenCalledOnce();
  });

  it.each([
    ['invalid', 'Enter the full UUID of the staff user.'],
    ['unavailable', 'Could not complete the request. Look up the status again.'],
  ] as const)('shows the %s lookup outcome', async (status, message) => {
    lookup.mockResolvedValue({ status });
    const { user } = prepare();

    await user.click(button('Look up super admin status'));
    expect(screen.getByText(message)).toBeDefined();
  });
});
