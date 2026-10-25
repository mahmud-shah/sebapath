// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffEnrollmentMessages } from '@/shared/i18n/get-staff-enrollment-messages';

import { enrollStaffMfa } from '../services/enroll-staff-mfa';
import type { StaffMfaEnrollmentResult } from '../types/staff-mfa-enrollment-result';
import { StaffMfaEnrollment } from './StaffMfaEnrollment';

const preferences = vi.hoisted(() => ({
  locale: 'en' as 'bn' | 'en',
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/enroll-staff-mfa', () => ({
  enrollStaffMfa: vi.fn(),
}));

vi.mock('./StaffMfaSetupDetails', () => ({
  StaffMfaSetupDetails: ({ secret }: { secret: string }) => (
    <p data-testid="setup-secret">{secret}</p>
  ),
}));

vi.mock('./StaffMfaVerificationForm', () => ({
  StaffMfaVerificationForm: ({
    factorId,
    onVerified,
  }: {
    factorId: string;
    onVerified: () => void;
  }) => (
    <button onClick={onVerified} data-factor-id={factorId}>
      Complete verification
    </button>
  ),
}));

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const enrollmentMock = vi.mocked(enrollStaffMfa);

const enrollment = {
  status: 'enrollment-created',
  factorId: '98000000-0000-4000-8000-000000000003',
  qrCode: 'data:image/svg+xml,%3Csvg%3E%3C%2Fsvg%3E',
  secret: 'JBSWY3DPEHPK3PXP',
} as const satisfies StaffMfaEnrollmentResult;

function renderEnrollment() {
  const onVerified = vi.fn();
  const onCheckState = vi.fn();

  const view = render(
    <StaffMfaEnrollment userId={userId} onVerified={onVerified} onCheckState={onCheckState} />,
  );

  return { ...view, onVerified, onCheckState };
}

describe('StaffMfaEnrollment', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    enrollmentMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)('waits for an explicit setup request in %s', (locale) => {
    preferences.locale = locale;
    const messages = getStaffEnrollmentMessages(locale);

    renderEnrollment();

    expect(screen.getByRole('heading', { name: messages.heading })).toBeDefined();
    expect(screen.getByRole('button', { name: messages.start })).toBeDefined();
    expect(enrollmentMock).not.toHaveBeenCalled();
  });

  it('prevents duplicate enrollment and removes the secret after verification', async () => {
    let resolveEnrollment: ((result: StaffMfaEnrollmentResult) => void) | undefined;

    enrollmentMock.mockImplementation(
      () =>
        new Promise<StaffMfaEnrollmentResult>((resolve) => {
          resolveEnrollment = resolve;
        }),
    );

    const { onVerified } = renderEnrollment();
    const messages = getStaffEnrollmentMessages('en');
    const start = screen.getByRole('button', { name: messages.start });

    fireEvent.click(start);
    fireEvent.click(start);

    expect(enrollmentMock).toHaveBeenCalledTimes(1);
    expect((start as HTMLButtonElement).disabled).toBe(true);
    expect(onVerified).not.toHaveBeenCalled();

    await act(async () => {
      resolveEnrollment?.(enrollment);
    });

    expect(screen.getByTestId('setup-secret').textContent).toBe(enrollment.secret);

    const verify = screen.getByRole('button', {
      name: 'Complete verification',
    });

    expect(verify.getAttribute('data-factor-id')).toBe(enrollment.factorId);

    fireEvent.click(verify);

    expect(onVerified).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('setup-secret')).toBeNull();
    expect(screen.getByText(messages.verifiedTitle)).toBeDefined();
  });

  it.each([
    { status: 'existing-factor' },
    { status: 'unfinished-enrollment' },
    { status: 'error', kind: 'signed-out' },
    { status: 'error', kind: 'rate-limited' },
    { status: 'error', kind: 'unavailable' },
  ] as const)('requires a state check after $status', async (result) => {
    const user = userEvent.setup();
    enrollmentMock.mockResolvedValue(result);

    const { onCheckState, onVerified } = renderEnrollment();
    const messages = getStaffEnrollmentMessages('en');

    await user.click(screen.getByRole('button', { name: messages.start }));

    const check = await screen.findByRole('button', {
      name: messages.checkState,
    });

    expect(screen.queryByRole('button', { name: messages.start })).toBeNull();
    expect(screen.queryByTestId('setup-secret')).toBeNull();
    expect(onVerified).not.toHaveBeenCalled();

    await user.click(check);

    expect(onCheckState).toHaveBeenCalledTimes(1);
    expect(enrollmentMock).toHaveBeenCalledTimes(1);
  });

  it('handles an unexpected failure without exposing its message', async () => {
    const user = userEvent.setup();
    enrollmentMock.mockRejectedValue(new Error('private diagnostic'));

    renderEnrollment();
    const messages = getStaffEnrollmentMessages('en');

    await user.click(screen.getByRole('button', { name: messages.start }));

    expect(await screen.findByText(messages.unavailable)).toBeDefined();
    expect(screen.queryByText('private diagnostic')).toBeNull();
  });

  it('ignores a pending enrollment result after the user changes', async () => {
    let resolveEnrollment: ((result: StaffMfaEnrollmentResult) => void) | undefined;

    enrollmentMock.mockImplementation(
      () =>
        new Promise<StaffMfaEnrollmentResult>((resolve) => {
          resolveEnrollment = resolve;
        }),
    );

    const { rerender, onVerified, onCheckState } = renderEnrollment();
    const messages = getStaffEnrollmentMessages('en');

    fireEvent.click(screen.getByRole('button', { name: messages.start }));

    rerender(
      <StaffMfaEnrollment
        userId={otherUserId}
        onVerified={onVerified}
        onCheckState={onCheckState}
      />,
    );

    await act(async () => {
      resolveEnrollment?.(enrollment);
    });

    expect(screen.queryByTestId('setup-secret')).toBeNull();
    expect(screen.getByRole('button', { name: messages.start })).toBeDefined();
    expect(onVerified).not.toHaveBeenCalled();
    expect(enrollmentMock).toHaveBeenCalledTimes(1);
  });
});
