// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffMfaMessages } from '@/shared/i18n/get-staff-mfa-messages';
import type { Locale } from '@/shared/i18n/types';

import { verifyStaffMfa } from '../services/verify-staff-mfa';
import type { StaffMfaVerificationResult } from '../types/staff-mfa-verification-result';
import { StaffMfaVerificationForm } from './StaffMfaVerificationForm';

const preferences = vi.hoisted(() => ({
  locale: 'en' as 'bn' | 'en',
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/verify-staff-mfa', () => ({
  verifyStaffMfa: vi.fn(),
}));

const verifyMock = vi.mocked(verifyStaffMfa);
const factorId = '98000000-0000-4000-8000-000000000001';
const otherFactorId = '98000000-0000-4000-8000-000000000002';
const en = getStaffMfaMessages('en');

describe('StaffMfaVerificationForm', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    verifyMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it.each<Locale>(['bn', 'en'])('renders accessible code input in %s', (locale) => {
    preferences.locale = locale;
    const messages = getStaffMfaMessages(locale);

    render(<StaffMfaVerificationForm factorId={factorId} onVerified={vi.fn()} />);

    const input = screen.getByLabelText(messages.code);

    expect(input.getAttribute('type')).toBe('text');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.getAttribute('autocomplete')).toBe('one-time-code');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(messages.heading);
  });

  it('focuses invalid input without submitting a request', async () => {
    const user = userEvent.setup();

    render(<StaffMfaVerificationForm factorId={factorId} onVerified={vi.fn()} />);

    await user.type(screen.getByLabelText(en.code), '12345');
    await user.click(screen.getByRole('button', { name: en.submit }));

    expect(screen.getByText(en.invalid)).toBeDefined();
    expect(document.activeElement).toBe(screen.getByLabelText(en.code));
    expect(screen.getByLabelText(en.code).getAttribute('aria-invalid')).toBe('true');
    expect(verifyMock).not.toHaveBeenCalled();
  });

  it('preserves leading zeros and blocks duplicate submissions', async () => {
    let complete: ((result: StaffMfaVerificationResult) => void) | undefined;

    verifyMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );

    const onVerified = vi.fn();
    const user = userEvent.setup();

    render(<StaffMfaVerificationForm factorId={factorId} onVerified={onVerified} />);

    const input = screen.getByLabelText(en.code) as HTMLInputElement;
    await user.type(input, '012345');

    const form = screen.getByRole('form', { name: en.heading });
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(verifyMock).toHaveBeenCalledExactlyOnceWith({
      factorId,
      code: '012345',
    });
    expect(onVerified).not.toHaveBeenCalled();
    expect(
      (screen.getByRole('button', { name: en.submitting }) as HTMLButtonElement).disabled,
    ).toBe(true);

    await act(async () => {
      complete?.({ status: 'verified' });
    });

    expect(onVerified).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('');
    expect(screen.getByText(en.verifiedTitle)).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('clears rejected codes and translates existing feedback', async () => {
    verifyMock.mockResolvedValue({
      status: 'error',
      kind: 'rejected',
    });

    const user = userEvent.setup();
    const onVerified = vi.fn();
    const view = render(<StaffMfaVerificationForm factorId={factorId} onVerified={onVerified} />);

    const input = screen.getByLabelText(en.code) as HTMLInputElement;
    await user.type(input, '123456');
    await user.click(screen.getByRole('button', { name: en.submit }));

    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.getByText(en.rejected)).toBeDefined();
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(onVerified).not.toHaveBeenCalled();

    preferences.locale = 'bn';
    view.rerender(<StaffMfaVerificationForm factorId={factorId} onVerified={onVerified} />);

    expect(screen.getByText(getStaffMfaMessages('bn').rejected)).toBeDefined();
  });

  it('reports rate limiting without automatically retrying', async () => {
    verifyMock.mockResolvedValue({
      status: 'error',
      kind: 'rate-limited',
    });

    const user = userEvent.setup();

    render(<StaffMfaVerificationForm factorId={factorId} onVerified={vi.fn()} />);

    await user.type(screen.getByLabelText(en.code), '123456');
    await user.click(screen.getByRole('button', { name: en.submit }));

    expect(await screen.findByText(en.rateLimited)).toBeDefined();
    expect(verifyMock).toHaveBeenCalledTimes(1);
  });

  it('handles unexpected errors without displaying internal details', async () => {
    verifyMock.mockRejectedValue(new Error('Internal provider details'));

    const user = userEvent.setup();

    render(<StaffMfaVerificationForm factorId={factorId} onVerified={vi.fn()} />);

    await user.type(screen.getByLabelText(en.code), '123456');
    await user.click(screen.getByRole('button', { name: en.submit }));

    expect(await screen.findByText(en.unavailable)).toBeDefined();
    expect(screen.queryByText('Internal provider details')).toBeNull();
  });

  it('ignores a late result after switching factors', async () => {
    let complete: ((result: StaffMfaVerificationResult) => void) | undefined;

    verifyMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );

    const user = userEvent.setup();
    const onVerified = vi.fn();
    const view = render(<StaffMfaVerificationForm factorId={factorId} onVerified={onVerified} />);

    await user.type(screen.getByLabelText(en.code), '123456');
    await user.click(screen.getByRole('button', { name: en.submit }));

    view.rerender(<StaffMfaVerificationForm factorId={otherFactorId} onVerified={onVerified} />);

    await act(async () => {
      complete?.({ status: 'verified' });
    });

    expect(onVerified).not.toHaveBeenCalled();
    expect((screen.getByLabelText(en.code) as HTMLInputElement).value).toBe('');
    expect(screen.queryByText(en.verifiedTitle)).toBeNull();
  });
});
