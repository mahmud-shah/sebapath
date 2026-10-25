// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffSignInMessages } from '@/shared/i18n/get-staff-sign-in-messages';
import type { Locale } from '@/shared/i18n/types';

import { signInStaff } from '../services/sign-in-staff';
import type { StaffSignInResult } from '../types/staff-sign-in-result';
import { StaffSignInForm } from './StaffSignInForm';

const preferences = vi.hoisted(() => ({
  locale: 'en' as 'bn' | 'en',
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/sign-in-staff', () => ({
  signInStaff: vi.fn(),
}));

const signInMock = vi.mocked(signInStaff);
const en = getStaffSignInMessages('en');

async function fillForm() {
  const user = userEvent.setup();

  await user.type(screen.getByLabelText(en.email), 'staff@example.com');
  await user.type(screen.getByLabelText(en.password), ' password-with-spaces ');

  return user;
}

describe('StaffSignInForm', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    signInMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it.each<Locale>(['bn', 'en'])('renders labeled fields in %s', (locale) => {
    preferences.locale = locale;
    const messages = getStaffSignInMessages(locale);

    render(<StaffSignInForm onSignedIn={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(messages.heading);
    expect(screen.getByLabelText(messages.email).getAttribute('autocomplete')).toBe('username');
    expect(screen.getByLabelText(messages.password).getAttribute('autocomplete')).toBe(
      'current-password',
    );
    expect(screen.getByLabelText(messages.password).getAttribute('type')).toBe('password');
  });

  it('focuses the first invalid field without sending credentials', async () => {
    const user = userEvent.setup();

    render(<StaffSignInForm onSignedIn={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: en.submit }));

    expect(document.activeElement).toBe(screen.getByLabelText(en.email));
    expect(screen.getByLabelText(en.email).getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(en.passwordError)).toBeDefined();
    expect(signInMock).not.toHaveBeenCalled();
  });

  it('allows password visibility to be toggled without submitting', async () => {
    render(<StaffSignInForm onSignedIn={vi.fn()} />);
    const user = await fillForm();
    const password = screen.getByLabelText(en.password) as HTMLInputElement;

    await user.click(screen.getByRole('button', { name: en.showPassword }));
    expect(password.type).toBe('text');
    expect(password.value).toBe(' password-with-spaces ');

    await user.click(screen.getByRole('button', { name: en.hidePassword }));
    expect(password.type).toBe('password');
    expect(signInMock).not.toHaveBeenCalled();
  });

  it('blocks duplicate submissions and clears the password after success', async () => {
    let complete: ((result: StaffSignInResult) => void) | undefined;

    signInMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );

    const onSignedIn = vi.fn();
    render(<StaffSignInForm onSignedIn={onSignedIn} />);
    await fillForm();

    const form = screen.getByRole('form', { name: en.heading });
    const password = screen.getByLabelText(en.password) as HTMLInputElement;

    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(signInMock).toHaveBeenCalledTimes(1);
    expect(signInMock).toHaveBeenCalledWith({
      email: 'staff@example.com',
      password: ' password-with-spaces ',
    });
    expect(
      (screen.getByRole('button', { name: en.submitting }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(onSignedIn).not.toHaveBeenCalled();

    await act(async () => {
      complete?.({ status: 'signed-in' });
    });

    expect(onSignedIn).toHaveBeenCalledTimes(1);
    expect(password.value).toBe('');
    expect(screen.getByText(en.nextTitle)).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('shows translated rejection feedback and allows another attempt', async () => {
    signInMock.mockResolvedValue({
      status: 'error',
      kind: 'rejected',
    });

    const onSignedIn = vi.fn();
    const view = render(<StaffSignInForm onSignedIn={onSignedIn} />);
    const user = await fillForm();

    await user.click(screen.getByRole('button', { name: en.submit }));

    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.getByText(en.rejected)).toBeDefined();
    expect(onSignedIn).not.toHaveBeenCalled();

    preferences.locale = 'bn';
    view.rerender(<StaffSignInForm onSignedIn={onSignedIn} />);

    const bn = getStaffSignInMessages('bn');
    expect(screen.getByText(bn.rejected)).toBeDefined();

    await user.click(screen.getByRole('button', { name: bn.submit }));
    expect(signInMock).toHaveBeenCalledTimes(2);
  });

  it('handles unexpected failures without showing internal error text', async () => {
    signInMock.mockRejectedValue(new Error('Internal authentication details'));

    render(<StaffSignInForm onSignedIn={vi.fn()} />);
    const user = await fillForm();

    await user.click(screen.getByRole('button', { name: en.submit }));

    expect(await screen.findByText(en.unavailable)).toBeDefined();
    expect(screen.queryByText('Internal authentication details')).toBeNull();
  });

  it('does not invoke navigation after the form has unmounted', async () => {
    let complete: ((result: StaffSignInResult) => void) | undefined;

    signInMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );

    const onSignedIn = vi.fn();
    const view = render(<StaffSignInForm onSignedIn={onSignedIn} />);
    const user = await fillForm();

    await user.click(screen.getByRole('button', { name: en.submit }));
    view.unmount();

    await act(async () => {
      complete?.({ status: 'signed-in' });
    });

    expect(onSignedIn).not.toHaveBeenCalled();
  });
});
