// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffMfaSetupMessages } from '@/shared/i18n/get-staff-mfa-setup-messages';

import { StaffMfaSetupDetails } from './StaffMfaSetupDetails';

const preferences = vi.hoisted(() => ({
  locale: 'en' as 'bn' | 'en',
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

const secret = 'JBSWY3DPEHPK3PXP';
const qrCode =
  'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3C%2Fsvg%3E';

describe('StaffMfaSetupDetails', () => {
  beforeEach(() => {
    preferences.locale = 'en';
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)('renders setup instructions in %s', (locale) => {
    preferences.locale = locale;
    const messages = getStaffMfaSetupMessages(locale);

    render(<StaffMfaSetupDetails qrCode={qrCode} secret={secret} />);

    expect(
      screen.getByRole('heading', {
        name: messages.heading,
        level: 2,
      }),
    ).toBeDefined();

    expect(screen.getByRole('img', { name: messages.qrAlt }).getAttribute('src')).toBe(qrCode);

    expect(screen.getByText(messages.privacy)).toBeDefined();
    expect(screen.getByText(messages.nextStep)).toBeDefined();
  });

  it('reveals a read-only manual setup key', async () => {
    const user = userEvent.setup();
    const messages = getStaffMfaSetupMessages('en');

    render(<StaffMfaSetupDetails qrCode={qrCode} secret={secret} />);

    const summary = screen.getByText(messages.manualHeading);
    const details = summary.closest('details');

    expect(details?.open).toBe(false);

    await user.click(summary);

    expect(details?.open).toBe(true);

    const input = screen.getByRole('textbox', {
      name: messages.keyLabel,
    }) as HTMLInputElement;

    expect(input.value).toBe(secret);
    expect(input.readOnly).toBe(true);
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('dir')).toBe('ltr');
  });

  it.each([
    'https://example.com/qr.svg',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '',
  ])('rejects an unsupported QR source: %s', (source) => {
    const messages = getStaffMfaSetupMessages('en');

    render(<StaffMfaSetupDetails qrCode={source} secret={secret} />);

    expect(screen.getByText(messages.unavailable)).toBeDefined();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByDisplayValue(secret)).toBeNull();
  });

  it.each(['', 'invalid key!', '<script>alert(1)</script>'])(
    'does not display invalid setup data',
    (invalidSecret) => {
      const messages = getStaffMfaSetupMessages('en');

      render(<StaffMfaSetupDetails qrCode={qrCode} secret={invalidSecret} />);

      expect(screen.getByText(messages.unavailable)).toBeDefined();
      expect(screen.queryByRole('img')).toBeNull();
      expect(document.querySelector('input')).toBeNull();
      expect(document.querySelector('script')).toBeNull();
    },
  );

  it('updates instructions when the language changes', () => {
    const { rerender } = render(<StaffMfaSetupDetails qrCode={qrCode} secret={secret} />);

    preferences.locale = 'bn';

    rerender(<StaffMfaSetupDetails qrCode={qrCode} secret={secret} />);

    const messages = getStaffMfaSetupMessages('bn');

    expect(screen.getByRole('heading', { name: messages.heading })).toBeDefined();
    expect(screen.getByText(messages.privacy)).toBeDefined();
  });

  it('renders the Supabase UTF-8 QR format with multiline SVG content', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">\n' +
      '<path fill="#000000" d="M0 0h10v10H0z"/>\n' +
      '</svg>';

    render(
      <StaffMfaSetupDetails qrCode={`data:image/svg+xml;utf-8,${svg}`} secret="JBSWY3DPEHPK3PXP" />,
    );

    expect(screen.getByRole('img').getAttribute('src')).toBe(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    );
  });
});
