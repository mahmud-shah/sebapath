// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bn } from '@/shared/i18n/bn';
import { en } from '@/shared/i18n/en';
import { getStaffInviteMessages } from '@/shared/i18n/get-staff-invite-messages';
import type { Locale } from '@/shared/i18n/types';

import { openStaffInviteLink } from '../services/open-staff-invite-link';
import { sendStaffInviteAcceptance } from '../services/send-staff-invite-acceptance';
import { StaffInviteAcceptPage } from './StaffInviteAcceptPage';

const preferences = vi.hoisted(() => ({ locale: 'en' as Locale }));

vi.mock('@/shared/preferences/hooks/use-preferences', async () => {
  const { bn: bnMessages } = await import('@/shared/i18n/bn');
  const { en: enMessages } = await import('@/shared/i18n/en');

  return {
    usePreferences: () => ({
      locale: preferences.locale,
      messages: preferences.locale === 'bn' ? bnMessages : enMessages,
    }),
  };
});

vi.mock('@/shared/ui/PreferencesControls', () => ({
  PreferencesControls: () => <span>Preferences</span>,
}));

vi.mock('../services/open-staff-invite-link', () => ({ openStaffInviteLink: vi.fn() }));
vi.mock('../services/send-staff-invite-acceptance', () => ({
  sendStaffInviteAcceptance: vi.fn(),
}));

const openMock = vi.mocked(openStaffInviteLink);
const acceptMock = vi.mocked(sendStaffInviteAcceptance);

const token = 'Ab9_-'.repeat(8) + 'xyz';
const password = 'correct horse battery';
const opened = {
  email: 'staff@example.org',
  expiresAt: '2026-12-07T04:00:00.000000+00:00',
  hospitalNameBn: 'ঢাকা মেডিকেল',
  hospitalNameEn: 'Dhaka Medical',
};

function text() {
  return getStaffInviteMessages(preferences.locale).page;
}

async function renderPage(hash = `#${token}`) {
  window.history.replaceState(null, '', `/staff/invite${hash}`);
  render(<StaffInviteAcceptPage />);
  await act(async () => undefined);
  return userEvent.setup();
}

async function fill(user: ReturnType<typeof userEvent.setup>, first: string, second = first) {
  await user.type(screen.getByLabelText(text().password, { exact: false }), first);
  await user.type(screen.getByLabelText(text().confirmPassword), second);
  await user.click(screen.getByRole('button', { name: text().submit }));
}

describe('StaffInviteAcceptPage', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    openMock.mockReset();
    acceptMock.mockReset();
    openMock.mockResolvedValue({ status: 'opened', data: opened });
    acceptMock.mockResolvedValue({ status: 'accepted' });
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it.each(['bn', 'en'] as const)(
    'opens the invite and removes the token from the address in %s',
    async (locale) => {
      preferences.locale = locale;
      await renderPage();

      expect(openMock).toHaveBeenCalledExactlyOnceWith({ token }, expect.any(AbortSignal));
      expect(window.location.hash).toBe('');
      expect(window.location.pathname).toBe('/staff/invite');
      expect(screen.getByRole('heading', { name: text().heading })).toBeDefined();
      expect(screen.getByText('staff@example.org')).toBeDefined();
      expect(
        screen.getByText(locale === 'bn' ? opened.hospitalNameBn : opened.hospitalNameEn),
      ).toBeDefined();
      expect(
        screen.getByRole('link', { name: (locale === 'bn' ? bn : en).navigation.skipToContent }),
      ).toBeDefined();
    },
  );

  it('accepts with a matching password and points to sign-in', async () => {
    const user = await renderPage();

    await fill(user, password);

    expect(acceptMock).toHaveBeenCalledExactlyOnceWith({ token, password });
    expect(screen.getByText(text().doneTitle)).toBeDefined();
    expect(screen.getByRole('link', { name: text().signIn }).getAttribute('href')).toBe('/staff');
    expect(screen.queryByLabelText(text().password, { exact: false })).toBeNull();
  });

  it('rejects a short password without sending', async () => {
    const user = await renderPage();

    await fill(user, 'short');

    expect(acceptMock).not.toHaveBeenCalled();
    expect(screen.getByText(text().passwordError)).toBeDefined();
  });

  it('rejects passwords that do not match without sending', async () => {
    const user = await renderPage();

    await fill(user, password, `${password}!`);

    expect(acceptMock).not.toHaveBeenCalled();
    expect(screen.getByText(text().mismatchError)).toBeDefined();
  });

  it('shows and hides both passwords', async () => {
    const user = await renderPage();
    const field = screen.getByLabelText(text().password, { exact: false }) as HTMLInputElement;

    expect(field.type).toBe('password');

    await user.click(screen.getByRole('button', { name: text().showPassword }));

    expect(field.type).toBe('text');
    expect((screen.getByLabelText(text().confirmPassword) as HTMLInputElement).type).toBe('text');
  });

  it.each([
    ['account-exists', 'accountExists'],
    ['weak-password', 'weakPassword'],
    ['outcome-unknown', 'outcomeUnknown'],
    ['unavailable', 'unavailable'],
  ] as const)('explains an %s result and keeps the form', async (status, key) => {
    acceptMock.mockResolvedValue({ status });
    const user = await renderPage();

    await fill(user, password);

    expect(screen.getByRole('alert').textContent).toContain(text()[key]);
    expect(screen.getByLabelText(text().password, { exact: false })).toBeDefined();
  });

  it('switches to the unavailable message when the invite was used meanwhile', async () => {
    acceptMock.mockResolvedValue({ status: 'invite-unavailable' });
    const user = await renderPage();

    await fill(user, password);

    expect(screen.getByText(text().unavailableTitle)).toBeDefined();
    expect(screen.queryByLabelText(text().password, { exact: false })).toBeNull();
  });

  it.each(['', '#', '#abc'])('reports the link "%s" as invalid', async (hash) => {
    openMock.mockResolvedValue({ status: 'invalid' });
    await renderPage(hash);

    expect(openMock).toHaveBeenCalledExactlyOnceWith({ token: null }, expect.any(AbortSignal));
    expect(screen.getByText(text().invalidTitle)).toBeDefined();
  });

  it('explains an expired, revoked or used invite', async () => {
    openMock.mockResolvedValue({ status: 'invite-unavailable' });
    await renderPage();

    expect(screen.getByText(text().unavailableTitle)).toBeDefined();
    expect(screen.getByText(text().unavailableDescription)).toBeDefined();
  });

  it('retries opening with the same token after a failure', async () => {
    openMock.mockResolvedValueOnce({ status: 'unavailable' });
    const user = await renderPage();

    await user.click(screen.getByRole('button', { name: text().retry }));
    await act(async () => undefined);

    expect(openMock).toHaveBeenLastCalledWith({ token }, expect.any(AbortSignal));
    expect(screen.getByText('staff@example.org')).toBeDefined();
  });
});
