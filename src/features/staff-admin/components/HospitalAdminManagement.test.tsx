// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchHospitalAdminMembership } from '../services/fetch-hospital-admin-membership';
import { sendHospitalAdminChange } from '../services/send-hospital-admin-change';
import type { HospitalAdminMembershipResult } from '../types/hospital-admin-membership-result';
import { HospitalAdminManagement } from './HospitalAdminManagement';

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({ locale: 'en' }),
}));

vi.mock('../services/fetch-hospital-admin-membership', () => ({
  fetchHospitalAdminMembership: vi.fn(),
}));

vi.mock('../services/send-hospital-admin-change', () => ({
  sendHospitalAdminChange: vi.fn(),
}));

const lookup = vi.mocked(fetchHospitalAdminMembership);
const save = vi.mocked(sendHospitalAdminChange);
const hospitalId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function prepare() {
  const onCheckState = vi.fn();
  render(<HospitalAdminManagement onCheckState={onCheckState} />);
  fireEvent.change(screen.getByLabelText('Hospital ID'), { target: { value: hospitalId } });
  fireEvent.change(screen.getByLabelText('Staff user ID'), { target: { value: userId } });
  return { user: userEvent.setup(), onCheckState };
}

function button(name: string) {
  return screen.getByRole('button', { name });
}

describe('hospital administrator management', () => {
  beforeEach(() => {
    lookup.mockReset();
    save.mockReset();
  });

  afterEach(cleanup);

  it.each([
    [null, true, null, 'Grant hospital access', 'Confirm grant'],
    [{ is_active: false, revision: 4 }, true, 4, 'Grant hospital access', 'Confirm grant'],
    [{ is_active: true, revision: 0 }, false, 0, 'Revoke hospital access', 'Confirm revocation'],
  ] as const)(
    'confirms the change for membership %j',
    async (membership, isActive, expectedRevision, action, confirm) => {
      lookup.mockResolvedValue({
        status: 'resolved',
        data: { hospital_id: hospitalId, user_id: userId, membership },
      });
      save.mockResolvedValue({ status: 'saved', revision: (expectedRevision ?? -1) + 1 });

      const { user } = prepare();
      await user.click(button('Look up assignment'));
      await user.click(button(action));
      expect(screen.getByText(hospitalId)).toBeDefined();
      expect(screen.getByText(userId)).toBeDefined();

      await user.click(button('Cancel'));
      expect(save).not.toHaveBeenCalled();

      await user.click(button(action));
      await user.click(button(confirm));
      expect(save).toHaveBeenCalledExactlyOnceWith(
        { hospitalId, userId, isActive, expectedRevision },
        expect.any(AbortSignal),
      );
      expect(await screen.findByText(/Change saved/)).toBeDefined();
      expect(screen.queryByRole('button', { name: action })).toBeNull();
    },
  );

  it.each(['conflict', 'outcome-unknown'] as const)(
    'requires a new lookup after %s',
    async (status) => {
      lookup.mockResolvedValue({
        status: 'resolved',
        data: { hospital_id: hospitalId, user_id: userId, membership: null },
      });
      save.mockResolvedValue({ status });
      const { user } = prepare();

      await user.click(button('Look up assignment'));
      await user.click(button('Grant hospital access'));
      await user.click(button('Confirm grant'));

      expect(
        await screen.findByText(status === 'conflict' ? /changed since/ : /may have been saved/),
      ).toBeDefined();
      expect(screen.queryByRole('button', { name: 'Confirm grant' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Grant hospital access' })).toBeNull();
      expect(save).toHaveBeenCalledOnce();
      expect(lookup).toHaveBeenCalledOnce();
    },
  );

  it('ignores a lookup that finishes after the target was edited', async () => {
    let finish!: (result: HospitalAdminMembershipResult) => void;
    lookup.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { user } = prepare();

    await user.click(button('Look up assignment'));
    await user.clear(screen.getByLabelText('Staff user ID'));
    expect(lookup.mock.calls[0]?.[1]?.aborted).toBe(true);

    await act(async () => {
      finish({
        status: 'resolved',
        data: { hospital_id: hospitalId, user_id: userId, membership: null },
      });
    });
    expect(screen.queryByRole('button', { name: 'Grant hospital access' })).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('requests a fresh staff access check if authorization has been lost', async () => {
    lookup.mockResolvedValue({ status: 'forbidden' });
    const { user, onCheckState } = prepare();

    await user.click(button('Look up assignment'));
    expect(onCheckState).toHaveBeenCalledOnce();
    expect(save).not.toHaveBeenCalled();
  });
});
