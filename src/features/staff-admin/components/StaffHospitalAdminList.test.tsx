// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getHospitalAdminDirectoryMessages } from '@/shared/i18n/get-hospital-admin-directory-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchHospitalAdmins } from '../services/fetch-hospital-admins';
import { sendHospitalAdminChange } from '../services/send-hospital-admin-change';
import { sendStaffUserLookup } from '../services/send-staff-user-lookup';
import type { HospitalAdminChangeResult } from '../types/hospital-admin-change-result';
import type { HospitalAdmin, HospitalAdminsResult } from '../types/hospital-admin-directory';
import { StaffHospitalAdminList } from './StaffHospitalAdminList';

const preferences = vi.hoisted(() => ({ locale: 'en' as Locale }));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-hospital-admins', () => ({ fetchHospitalAdmins: vi.fn() }));
vi.mock('../services/send-hospital-admin-change', () => ({ sendHospitalAdminChange: vi.fn() }));
vi.mock('../services/send-staff-user-lookup', () => ({ sendStaffUserLookup: vi.fn() }));

const listMock = vi.mocked(fetchHospitalAdmins);
const changeMock = vi.mocked(sendHospitalAdminChange);
const lookupMock = vi.mocked(sendStaffUserLookup);
const scrollIntoView = vi.fn();

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const newId = '98000000-0000-4000-8000-000000000009';

const activeAdmin: HospitalAdmin = {
  user_id: '98000000-0000-4000-8000-000000000002',
  email: 'active@example.com',
  is_active: true,
  revision: 3,
};

const inactiveAdmin: HospitalAdmin = {
  user_id: '98000000-0000-4000-8000-000000000003',
  email: 'inactive@example.com',
  is_active: false,
  revision: 7,
};

function listing(admins: readonly HospitalAdmin[] = [activeAdmin, inactiveAdmin]) {
  return {
    status: 'resolved',
    data: { user_id: userId, hospital_id: hospitalId, admins: [...admins] },
  } satisfies HospitalAdminsResult;
}

function messages() {
  return getHospitalAdminDirectoryMessages(preferences.locale);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function setup() {
  const onCheckState = vi.fn();
  const view = render(
    <StaffHospitalAdminList userId={userId} hospitalId={hospitalId} onCheckState={onCheckState} />,
  );
  return { ...view, onCheckState, user: userEvent.setup() };
}

function adminButton(action: string, email: string) {
  return screen.getByRole('button', { name: `${action}: ${email}` });
}

async function ready() {
  await screen.findByText('active@example.com');
}

async function findAccount(user: ReturnType<typeof userEvent.setup>, email: string) {
  await user.click(screen.getByRole('textbox', { name: messages().email }));
  await user.paste(email);
  await user.click(screen.getByRole('button', { name: messages().find }));
}

describe('StaffHospitalAdminList', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
    listMock.mockReset();
    changeMock.mockReset();
    lookupMock.mockReset();
    listMock.mockResolvedValue(listing());
    changeMock.mockResolvedValue({ status: 'saved', revision: 4 });
  });

  afterEach(cleanup);

  it.each(['bn', 'en'] as const)(
    'lists admins by email with their status in %s',
    async (locale) => {
      preferences.locale = locale;
      const text = getHospitalAdminDirectoryMessages(locale);
      setup();

      expect(screen.getByText(text.loading)).toBeDefined();
      await ready();

      expect(listMock).toHaveBeenCalledExactlyOnceWith(
        userId,
        { hospitalId },
        expect.any(AbortSignal),
      );
      expect(screen.getByRole('heading', { name: text.heading })).toBeDefined();
      expect(adminButton(text.revoke, 'active@example.com')).toBeDefined();
      expect(adminButton(text.restore, 'inactive@example.com')).toBeDefined();
      expect(screen.getByText(text.active)).toBeDefined();
      expect(screen.getByText(text.inactive)).toBeDefined();
    },
  );

  it('shows the empty state and an account without email', async () => {
    listMock.mockResolvedValueOnce(listing([]));
    const { unmount } = setup();

    expect(await screen.findByText(messages().empty)).toBeDefined();
    unmount();

    listMock.mockResolvedValueOnce(listing([{ ...activeAdmin, email: null }]));
    setup();

    expect(await screen.findByText(messages().noEmail)).toBeDefined();
  });

  it.each([
    [activeAdmin, 'revoke', 'confirmRevoke', false],
    [inactiveAdmin, 'restore', 'confirmRestore', true],
  ] as const)(
    'confirms before changing %j and reveals it after reloading',
    async (admin, action, question, isActive) => {
      const { user } = setup();
      await ready();

      await user.click(adminButton(messages()[action], admin.email ?? ''));

      expect(screen.getByText(messages()[question])).toBeDefined();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: messages().confirm }));

      const other = admin === activeAdmin ? inactiveAdmin : activeAdmin;

      expect(
        adminButton(other.is_active ? messages().revoke : messages().restore, other.email ?? ''),
      ).toHaveProperty('disabled', true);
      expect(screen.getByRole('button', { name: messages().find })).toHaveProperty(
        'disabled',
        true,
      );

      await user.click(screen.getByRole('button', { name: messages().cancel }));

      expect(screen.queryByText(messages()[question])).toBeNull();
      expect(changeMock).not.toHaveBeenCalled();

      await user.click(adminButton(messages()[action], admin.email ?? ''));
      await user.click(screen.getByRole('button', { name: messages().confirm }));

      expect(changeMock).toHaveBeenCalledExactlyOnceWith({
        hospitalId,
        userId: admin.user_id,
        isActive,
        expectedRevision: admin.revision,
      });
      expect(await screen.findByText(messages().saved)).toBeDefined();
      expect(listMock).toHaveBeenCalledTimes(2);

      await waitFor(() => {
        expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
      });
      const revealed = adminButton(messages()[action], admin.email ?? '');
      expect(scrollIntoView.mock.contexts[0]).toBe(revealed.closest('li'));
      expect(document.activeElement).toBe(revealed);
    },
  );

  it('adds a found account after confirmation and reveals it', async () => {
    const added = { user_id: newId, email: 'new@example.com', is_active: true, revision: 0 };
    lookupMock.mockResolvedValue({
      status: 'resolved',
      data: { email: 'new@example.com', user_id: newId },
    });
    listMock
      .mockResolvedValueOnce(listing())
      .mockResolvedValueOnce(listing([activeAdmin, inactiveAdmin, added]));
    const { user } = setup();
    await ready();

    await findAccount(user, '  New@Example.com ');

    expect(lookupMock).toHaveBeenCalledExactlyOnceWith({ email: 'new@example.com' });
    expect(screen.getByText(messages().confirmAdd)).toBeDefined();
    expect(screen.getByText('new@example.com')).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages().confirm }));

    expect(changeMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      userId: newId,
      isActive: true,
      expectedRevision: null,
    });
    expect(await screen.findByText(messages().saved)).toBeDefined();

    await waitFor(() => {
      expect(document.activeElement).toBe(adminButton(messages().revoke, 'new@example.com'));
    });
  });

  it('rejects an incomplete email without looking it up', async () => {
    const { user } = setup();
    await ready();

    await findAccount(user, 'not-an-email');

    expect(lookupMock).not.toHaveBeenCalled();
    expect(
      screen.getByRole('textbox', { name: messages().email }).getAttribute('aria-invalid'),
    ).toBe('true');
    expect(screen.getAllByText(messages().invalidEmail).length).toBeGreaterThan(0);
  });

  it.each([
    [{ email: 'nobody@example.com', user_id: null }, 'noAccount'],
    [{ email: 'active@example.com', user_id: activeAdmin.user_id }, 'alreadyActive'],
    [{ email: 'inactive@example.com', user_id: inactiveAdmin.user_id }, 'alreadyInactive'],
  ] as const)('explains lookup %j without offering to add', async (data, message) => {
    lookupMock.mockResolvedValue({ status: 'resolved', data });
    const { user } = setup();
    await ready();

    await findAccount(user, data.email);

    expect(screen.getByText(messages()[message])).toBeDefined();
    expect(screen.queryByText(messages().confirmAdd)).toBeNull();
    expect(changeMock).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 'ambiguous' }, 'ambiguous'],
    [{ status: 'unavailable' }, 'lookupUnavailable'],
    [{ status: 'invalid' }, 'invalidEmail'],
  ] as const)('reports lookup failure %j', async (result, message) => {
    lookupMock.mockResolvedValue(result);
    const { user, onCheckState } = setup();
    await ready();

    await findAccount(user, 'someone@example.com');

    expect(screen.getAllByText(messages()[message]).length).toBeGreaterThan(0);
    expect(onCheckState).not.toHaveBeenCalled();
  });

  it('treats a thrown lookup as unavailable', async () => {
    lookupMock.mockRejectedValue(new Error('Network detail'));
    const { user } = setup();
    await ready();

    await findAccount(user, 'someone@example.com');

    expect(screen.getByText(messages().lookupUnavailable)).toBeDefined();
  });

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'requests an access check after a %s lookup',
    async (status) => {
      lookupMock.mockResolvedValue({ status });
      const { user, onCheckState } = setup();
      await ready();

      await findAccount(user, 'someone@example.com');

      expect(onCheckState).toHaveBeenCalledOnce();
      expect(screen.getByText(messages()[status])).toBeDefined();
    },
  );

  it.each([
    ['conflict', 'conflict'],
    ['membership-not-found', 'conflict'],
    ['outcome-unknown', 'outcome-unknown'],
  ] as const)('reloads the list after %s and explains it', async (status, message) => {
    changeMock.mockResolvedValue({ status });
    const { user } = setup();
    await ready();

    await user.click(adminButton(messages().revoke, 'active@example.com'));
    await user.click(screen.getByRole('button', { name: messages().confirm }));

    expect(await screen.findByText(messages()[message])).toBeDefined();
    expect(listMock).toHaveBeenCalledTimes(2);
    expect(changeMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['user-not-eligible', 'user-not-eligible'],
    ['hospital-not-found', 'hospital-not-found'],
    ['invalid', 'saveUnavailable'],
    ['unavailable', 'saveUnavailable'],
  ] as const)('keeps the list after %s', async (status, message) => {
    changeMock.mockResolvedValue({ status });
    const { user, onCheckState } = setup();
    await ready();

    await user.click(adminButton(messages().revoke, 'active@example.com'));
    await user.click(screen.getByRole('button', { name: messages().confirm }));

    expect(await screen.findByText(messages()[message])).toBeDefined();
    expect(listMock).toHaveBeenCalledTimes(1);
    expect(onCheckState).not.toHaveBeenCalled();
    expect(screen.queryByText(messages().confirmRevoke)).toBeNull();
  });

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'requests an access check after a %s change',
    async (status) => {
      changeMock.mockResolvedValue({ status });
      const { user, onCheckState } = setup();
      await ready();

      await user.click(adminButton(messages().revoke, 'active@example.com'));
      await user.click(screen.getByRole('button', { name: messages().confirm }));

      expect(await screen.findByText(messages()[status])).toBeDefined();
      expect(onCheckState).toHaveBeenCalledOnce();
      expect(listMock).toHaveBeenCalledTimes(1);
    },
  );

  it('treats a thrown change as an uncertain outcome', async () => {
    changeMock.mockRejectedValue(new Error('Network detail'));
    const { user } = setup();
    await ready();

    await user.click(adminButton(messages().revoke, 'active@example.com'));
    await user.click(screen.getByRole('button', { name: messages().confirm }));

    expect(await screen.findByText(messages()['outcome-unknown'])).toBeDefined();
  });

  it('sends one change while a save is in progress', async () => {
    const pending = deferred<HospitalAdminChangeResult>();
    changeMock.mockReturnValue(pending.promise);
    const { user } = setup();
    await ready();

    await user.click(adminButton(messages().revoke, 'active@example.com'));
    const confirmButton = screen.getByRole('button', { name: messages().confirm });

    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);

    expect(changeMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(messages().saving)).toBeDefined();
    expect(adminButton(messages().restore, 'inactive@example.com')).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.getByRole('button', { name: messages().find })).toHaveProperty('disabled', true);

    await act(async () => {
      pending.resolve({ status: 'saved', revision: 4 });
    });

    expect(await screen.findByText(messages().saved)).toBeDefined();
  });

  it('sends one lookup while a lookup is in progress', async () => {
    const pending = deferred<Awaited<ReturnType<typeof sendStaffUserLookup>>>();
    lookupMock.mockReturnValue(pending.promise);
    const { user } = setup();
    await ready();

    await findAccount(user, 'new@example.com');
    fireEvent.submit(screen.getByRole('button', { name: messages().find }).closest('form')!);

    expect(lookupMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(messages().finding)).toBeDefined();

    await act(async () => {
      pending.resolve({ status: 'resolved', data: { email: 'new@example.com', user_id: null } });
    });

    expect(screen.getByText(messages().noAccount)).toBeDefined();
  });

  it('ignores a change that finishes after the list was closed', async () => {
    const pending = deferred<HospitalAdminChangeResult>();
    changeMock.mockReturnValue(pending.promise);
    const { user, unmount, onCheckState } = setup();
    await ready();

    await user.click(adminButton(messages().revoke, 'active@example.com'));
    await user.click(screen.getByRole('button', { name: messages().confirm }));
    unmount();

    await act(async () => {
      pending.resolve({ status: 'forbidden' });
    });

    expect(onCheckState).not.toHaveBeenCalled();
    expect(listMock).toHaveBeenCalledTimes(1);
  });

  it('ignores a lookup that finishes after the list was closed', async () => {
    const pending = deferred<Awaited<ReturnType<typeof sendStaffUserLookup>>>();
    lookupMock.mockReturnValue(pending.promise);
    const { user, unmount, onCheckState } = setup();
    await ready();

    await findAccount(user, 'new@example.com');
    unmount();

    await act(async () => {
      pending.resolve({ status: 'forbidden' });
    });

    expect(onCheckState).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 'unavailable' }, 'unavailable', 'retry'],
    [{ status: 'invalid' }, 'unavailable', 'retry'],
    [{ status: 'hospital-not-found' }, 'hospital-not-found', 'reload'],
  ] as const)('reloads the list on request after %j', async (result, message, action) => {
    listMock.mockResolvedValueOnce(result);
    const { user } = setup();

    expect(await screen.findByText(messages()[message])).toBeDefined();
    expect(screen.queryByRole('button', { name: messages().find })).toBeNull();

    await user.click(screen.getByRole('button', { name: messages()[action] }));
    await ready();

    expect(listMock).toHaveBeenCalledTimes(2);
  });

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'offers an access check when the list fails with %s',
    async (status) => {
      listMock.mockResolvedValue({ status });
      const { user, onCheckState } = setup();

      await user.click(await screen.findByRole('button', { name: messages().checkAccess }));

      expect(onCheckState).toHaveBeenCalledOnce();
    },
  );

  it('cancels the list request when closed', () => {
    listMock.mockReturnValue(new Promise<HospitalAdminsResult>(() => {}));
    const { unmount } = setup();

    unmount();

    expect(listMock.mock.calls[0]?.[2]?.aborted).toBe(true);
  });
});
