// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffInviteMessages } from '@/shared/i18n/get-staff-invite-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffInvites } from '../services/fetch-staff-invites';
import { sendStaffInvite } from '../services/send-staff-invite';
import { sendStaffInviteRevoke } from '../services/send-staff-invite-revoke';
import type { PendingStaffInvite, StaffInviteLinkResult } from '../types/staff-invites';
import { StaffInvitePanel } from './StaffInvitePanel';

const preferences = vi.hoisted(() => ({ locale: 'en' as Locale }));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-invites', () => ({ fetchStaffInvites: vi.fn() }));
vi.mock('../services/send-staff-invite', () => ({ sendStaffInvite: vi.fn() }));
vi.mock('../services/send-staff-invite-revoke', () => ({ sendStaffInviteRevoke: vi.fn() }));

const listMock = vi.mocked(fetchStaffInvites);
const createMock = vi.mocked(sendStaffInvite);
const revokeMock = vi.mocked(sendStaffInviteRevoke);

const hospitalId = '10000000-0000-4000-8000-000000000001';
const inviteUrl = 'http://localhost:3000/staff/invite#Ab9_-Ab9_-Ab9_-Ab9_-Ab9_-Ab9_-Ab9_-Ab9_-xyz';

const pending: PendingStaffInvite = {
  invite_id: 'c0000000-0000-4000-8000-000000000001',
  email: 'pending@example.org',
  created_at: '2026-12-05T04:00:00.000000+00:00',
  expires_at: '2026-12-07T04:00:00.000000+00:00',
  expired: false,
};

const expired: PendingStaffInvite = {
  ...pending,
  invite_id: 'c0000000-0000-4000-8000-000000000002',
  email: 'old@example.org',
  expired: true,
};

const createdResult: StaffInviteLinkResult = {
  status: 'created',
  data: {
    inviteId: 'c0000000-0000-4000-8000-000000000003',
    email: 'new@example.org',
    expiresAt: '2026-12-08T04:00:00.000000+00:00',
    inviteUrl,
  },
};

function text() {
  return getStaffInviteMessages(preferences.locale).panel;
}

function setup() {
  const onCheckState = vi.fn();
  render(<StaffInvitePanel hospitalId={hospitalId} onCheckState={onCheckState} />);
  return { onCheckState, user: userEvent.setup() };
}

async function ready() {
  await act(async () => undefined);
}

describe('StaffInvitePanel', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    listMock.mockReset();
    createMock.mockReset();
    revokeMock.mockReset();
    listMock.mockResolvedValue({ status: 'resolved', data: [pending, expired] });
    createMock.mockResolvedValue(createdResult);
    revokeMock.mockResolvedValue({ status: 'revoked' });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it.each(['bn', 'en'] as const)('lists pending and expired invites in %s', async (locale) => {
    preferences.locale = locale;
    setup();
    await ready();

    expect(screen.getByRole('heading', { name: text().heading })).toBeDefined();
    expect(listMock).toHaveBeenCalledExactlyOnceWith({ hospitalId }, expect.any(AbortSignal));

    const items = screen.getAllByRole('listitem');
    expect(items[0]?.textContent).toContain('pending@example.org');
    expect(items[0]?.textContent).toContain(text().expiresAt);
    expect(items[1]?.textContent).toContain('old@example.org');
    expect(items[1]?.textContent).toContain(text().expired);
  });

  it('says when there are no pending invites', async () => {
    listMock.mockResolvedValue({ status: 'resolved', data: [] });
    setup();
    await ready();

    expect(screen.getByText(text().noPending)).toBeDefined();
  });

  it('creates an invite, shows its link once and reloads the list', async () => {
    const { user } = setup();
    await ready();

    await user.type(screen.getByLabelText(text().email, { exact: false }), ' New@Example.org ');
    await user.click(screen.getByRole('button', { name: text().create }));

    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      email: 'new@example.org',
    });
    expect((screen.getByLabelText(text().linkLabel) as HTMLInputElement).value).toBe(inviteUrl);
    expect(screen.getByText(text().linkWarning)).toBeDefined();
    expect(screen.getByText('new@example.org')).toBeDefined();
    expect((screen.getByLabelText(text().email, { exact: false }) as HTMLInputElement).value).toBe(
      '',
    );
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
  });

  it('copies the link', async () => {
    const { user } = setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await ready();

    await user.type(screen.getByLabelText(text().email, { exact: false }), 'new@example.org');
    await user.click(screen.getByRole('button', { name: text().create }));
    await user.click(screen.getByRole('button', { name: text().copy }));

    expect(writeText).toHaveBeenCalledExactlyOnceWith(inviteUrl);
    expect(screen.getByText(text().copied)).toBeDefined();
  });

  it('selects the link when copying fails', async () => {
    const { user } = setup();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    await ready();

    await user.type(screen.getByLabelText(text().email, { exact: false }), 'new@example.org');
    await user.click(screen.getByRole('button', { name: text().create }));
    await user.click(screen.getByRole('button', { name: text().copy }));

    expect(screen.getByText(text().copyFailed)).toBeDefined();
    const link = screen.getByLabelText(text().linkLabel) as HTMLInputElement;
    expect(document.activeElement).toBe(link);
  });

  it('checks the email before sending', async () => {
    const { user } = setup();
    await ready();

    await user.type(screen.getByLabelText(text().email, { exact: false }), 'not-an-email');
    await user.click(screen.getByRole('button', { name: text().create }));

    expect(createMock).not.toHaveBeenCalled();
    expect(screen.getAllByText(text().invalidEmail).length).toBeGreaterThan(0);
  });

  it.each([
    ['account-exists', 'accountExists', false],
    ['conflict', 'conflict', true],
    ['outcome-unknown', 'createUnknown', true],
    ['unavailable', 'createUnavailable', false],
    ['hospital-not-found', 'hospital-not-found', false],
  ] as const)('explains a %s result', async (status, key, reloads) => {
    createMock.mockResolvedValue({ status });
    const { user, onCheckState } = setup();
    await ready();

    await user.type(screen.getByLabelText(text().email, { exact: false }), 'new@example.org');
    await user.click(screen.getByRole('button', { name: text().create }));

    expect(screen.getByText(text()[key])).toBeDefined();
    expect(screen.queryByLabelText(text().linkLabel)).toBeNull();
    expect(onCheckState).not.toHaveBeenCalled();
    await ready();
    expect(listMock).toHaveBeenCalledTimes(reloads ? 2 : 1);
  });

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'rechecks access after %s',
    async (status) => {
      createMock.mockResolvedValue({ status });
      const { user, onCheckState } = setup();
      await ready();

      await user.type(screen.getByLabelText(text().email, { exact: false }), 'new@example.org');
      await user.click(screen.getByRole('button', { name: text().create }));

      expect(onCheckState).toHaveBeenCalledTimes(1);
      expect(screen.getByText(text()[status])).toBeDefined();
    },
  );

  it('revokes an invite after confirmation', async () => {
    const { user } = setup();
    await ready();

    await user.click(screen.getByRole('button', { name: `${text().revoke}: pending@example.org` }));

    expect(screen.getByText(text().confirmRevoke)).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: text().confirm }));

    await user.click(screen.getByRole('button', { name: text().confirm }));

    expect(revokeMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      inviteId: pending.invite_id,
    });
    expect(screen.getByText(text().revoked)).toBeDefined();
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
  });

  it('keeps the invite when revoking is cancelled', async () => {
    const { user } = setup();
    await ready();

    await user.click(screen.getByRole('button', { name: `${text().revoke}: pending@example.org` }));
    await user.click(screen.getByRole('button', { name: text().cancel }));

    expect(revokeMock).not.toHaveBeenCalled();
    expect(screen.queryByText(text().confirmRevoke)).toBeNull();
  });

  it.each([
    ['invite-not-found', 'inviteNotFound'],
    ['outcome-unknown', 'revokeUnknown'],
  ] as const)('explains a %s revoke and reloads', async (status, key) => {
    revokeMock.mockResolvedValue({ status });
    const { user } = setup();
    await ready();

    await user.click(screen.getByRole('button', { name: `${text().revoke}: pending@example.org` }));
    await user.click(screen.getByRole('button', { name: text().confirm }));

    expect(screen.getByText(text()[key])).toBeDefined();
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
  });

  it('offers a retry when the list cannot load', async () => {
    listMock.mockResolvedValueOnce({ status: 'unavailable' });
    const { user } = setup();
    await ready();

    expect(screen.getByText(text().unavailable)).toBeDefined();

    await user.click(screen.getByRole('button', { name: text().retry }));

    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
  });

  it('offers an access check when the list needs it', async () => {
    listMock.mockResolvedValue({ status: 'mfa-required' });
    const { user, onCheckState } = setup();
    await ready();

    await user.click(screen.getByRole('button', { name: text().checkAccess }));

    expect(onCheckState).toHaveBeenCalledTimes(1);
  });
});
