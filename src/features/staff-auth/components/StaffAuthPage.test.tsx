// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { en } from '@/shared/i18n/en';
import { getStaffPageMessages } from '@/shared/i18n/get-staff-page-messages';

import { signOutStaff } from '../services/sign-out-staff';
import type { StaffAuthState } from '../types/staff-auth-state';
import type { StaffSignOutResult } from '../types/staff-sign-out-result';
import { StaffAuthPage } from './StaffAuthPage';

const auth = vi.hoisted(() => ({
  state: { status: 'loading' } as StaffAuthState,
  reload: vi.fn<() => void>(),
}));

vi.mock('../hooks/use-staff-auth-state', () => ({
  useStaffAuthState: () => ({
    state: auth.state,
    reload: auth.reload,
  }),
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({
    locale: 'en',
    messages: en,
  }),
}));

vi.mock('@/shared/ui/PreferencesControls', () => ({
  PreferencesControls: () => <span>Preferences</span>,
}));

vi.mock('../services/sign-out-staff', () => ({
  signOutStaff: vi.fn(),
}));

vi.mock('./StaffSignInForm', () => ({
  StaffSignInForm: ({ onSignedIn }: { onSignedIn: () => void }) => (
    <button onClick={onSignedIn}>Complete sign-in</button>
  ),
}));

vi.mock('./StaffMfaEnrollment', () => ({
  StaffMfaEnrollment: ({
    onVerified,
    onCheckState,
  }: {
    onVerified: () => void;
    onCheckState: () => void;
  }) => (
    <div>
      <p>Enrollment screen</p>
      <button onClick={onVerified}>Complete enrollment</button>
      <button onClick={onCheckState}>Recheck enrollment</button>
    </div>
  ),
}));

vi.mock('./StaffMfaChallenge', () => ({
  StaffMfaChallenge: ({
    unfinished,
    onVerified,
  }: {
    unfinished: boolean;
    onVerified: () => void;
  }) => (
    <div>
      <p>{unfinished ? 'Unfinished challenge' : 'Existing challenge'}</p>
      <button onClick={onVerified}>Complete challenge</button>
    </div>
  ),
}));

const signOutMock = vi.mocked(signOutStaff);
const messages = getStaffPageMessages('en');
const userId = '98000000-0000-4000-8000-000000000001';

describe('StaffAuthPage', () => {
  beforeEach(() => {
    auth.state = { status: 'loading' };
    auth.reload.mockReset();
    signOutMock.mockReset();
    signOutMock.mockResolvedValue({ status: 'signed-out' });
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading without authentication controls', () => {
    render(<StaffAuthPage />);

    expect(screen.getByRole('heading', { name: messages.loadingTitle })).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.signOut })).toBeNull();
  });

  it('reloads state after sign-in', async () => {
    const user = userEvent.setup();
    auth.state = { status: 'signed-out' };

    render(<StaffAuthPage />);

    await user.click(screen.getByRole('button', { name: 'Complete sign-in' }));

    expect(auth.reload).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: messages.signOut })).toBeNull();
  });

  it('connects enrollment completion and rechecking', async () => {
    const user = userEvent.setup();
    auth.state = { status: 'enrollment-required', userId };

    render(<StaffAuthPage />);

    await user.click(screen.getByRole('button', { name: 'Complete enrollment' }));
    await user.click(screen.getByRole('button', { name: 'Recheck enrollment' }));

    expect(auth.reload).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['verification-required', 'Existing challenge'],
    ['unfinished-enrollment', 'Unfinished challenge'],
  ] as const)('connects %s to verification', async (status, label) => {
    const user = userEvent.setup();

    auth.state = {
      status,
      userId,
      factors: [],
    };

    render(<StaffAuthPage />);

    expect(screen.getByText(label)).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Complete challenge' }));

    expect(auth.reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['unavailable', messages.unavailableTitle],
    ['unsupported-factor', messages.unsupportedTitle],
  ] as const)('offers retry for %s', async (status, title) => {
    const user = userEvent.setup();
    auth.state = { status };

    render(<StaffAuthPage />);

    expect(screen.getByRole('heading', { name: title })).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.retry }));

    expect(auth.reload).toHaveBeenCalledTimes(1);
  });

  it('does not describe MFA verification as administrative authorization', () => {
    auth.state = { status: 'mfa-verified', userId };

    render(<StaffAuthPage />);

    expect(screen.getByRole('heading', { name: messages.verifiedTitle })).toBeDefined();
    expect(screen.getByText(messages.verifiedDescription)).toBeDefined();
  });

  it('removes enrollment while signing out and reloads after success', async () => {
    const user = userEvent.setup();
    let complete: ((result: StaffSignOutResult) => void) | undefined;

    auth.state = { status: 'enrollment-required', userId };
    signOutMock.mockImplementation(
      () =>
        new Promise<StaffSignOutResult>((resolve) => {
          complete = resolve;
        }),
    );

    render(<StaffAuthPage />);

    await user.click(screen.getByRole('button', { name: messages.signOut }));

    expect(screen.queryByText('Enrollment screen')).toBeNull();
    expect(screen.getByRole('heading', { name: messages.signingOutTitle })).toBeDefined();
    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(auth.reload).not.toHaveBeenCalled();

    await act(async () => {
      complete?.({ status: 'signed-out' });
    });

    expect(auth.reload).toHaveBeenCalledTimes(1);
  });

  it('shows recovery after a sign-out error without restoring enrollment', async () => {
    const user = userEvent.setup();
    auth.state = { status: 'enrollment-required', userId };

    signOutMock.mockResolvedValue({
      status: 'error',
      kind: 'unavailable',
    });

    render(<StaffAuthPage />);

    await user.click(screen.getByRole('button', { name: messages.signOut }));

    expect(
      await screen.findByRole('heading', {
        name: messages.signOutErrorTitle,
      }),
    ).toBeDefined();
    expect(screen.queryByText('Enrollment screen')).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.retry }));

    expect(auth.reload).toHaveBeenCalledTimes(1);
  });

  it('ignores sign-out completion after the panel has unmounted', async () => {
    const user = userEvent.setup();
    let complete: ((result: StaffSignOutResult) => void) | undefined;

    auth.state = { status: 'enrollment-required', userId };
    signOutMock.mockImplementation(
      () =>
        new Promise<StaffSignOutResult>((resolve) => {
          complete = resolve;
        }),
    );

    const { rerender } = render(<StaffAuthPage />);

    await user.click(screen.getByRole('button', { name: messages.signOut }));

    auth.state = { status: 'signed-out' };
    rerender(<StaffAuthPage />);

    await act(async () => {
      complete?.({ status: 'signed-out' });
    });

    expect(auth.reload).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Complete sign-in' })).toBeDefined();
  });
});
