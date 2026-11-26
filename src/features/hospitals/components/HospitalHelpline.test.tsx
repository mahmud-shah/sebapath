// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { getTestTrustMessages } from '@/shared/i18n/get-test-trust-messages';

import { HospitalHelpline } from './HospitalHelpline';

const verified = {
  helpline: '16263',
  helpline_verified_at: '2026-11-24T18:30:00+00:00',
  is_demo: false,
};

afterEach(cleanup);

describe('HospitalHelpline', () => {
  it.each(['bn', 'en'] as const)('offers a call link with the check date in %s', (locale) => {
    const messages = getTestTrustMessages(locale);

    render(<HospitalHelpline hospital={verified} locale={locale} />);

    expect(screen.getByRole('heading', { level: 2, name: messages.helplineHeading })).toBeDefined();

    const link = screen.getByRole('link', { name: `${messages.call}: 16263` });

    expect(link.getAttribute('href')).toBe('tel:16263');
    expect(screen.getByText(new RegExp(messages.verifiedAt)).querySelector('time')?.dateTime).toBe(
      verified.helpline_verified_at,
    );
  });

  it('dials the number without spaces while showing it as entered', () => {
    render(
      <HospitalHelpline hospital={{ ...verified, helpline: '+880 2 55165088' }} locale="en" />,
    );

    expect(screen.getByRole('link', { name: /\+880 2 55165088/ }).getAttribute('href')).toBe(
      'tel:+880255165088',
    );
  });

  it('shows the check date in Dhaka time', () => {
    render(<HospitalHelpline hospital={verified} locale="en" />);

    expect(screen.getByText('Nov 25, 2026')).toBeDefined();
  });

  it.each([
    { ...verified, is_demo: true },
    { ...verified, helpline: null, helpline_verified_at: null },
    { ...verified, helpline_verified_at: null },
    { ...verified, helpline: 'call the office' },
  ])('shows nothing for a helpline patients should not call: %j', (hospital) => {
    const { container } = render(<HospitalHelpline hospital={hospital} locale="en" />);

    expect(container.childElementCount).toBe(0);
  });
});
