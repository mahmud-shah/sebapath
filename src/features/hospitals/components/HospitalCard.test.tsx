// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { bn } from '@/shared/i18n/bn';
import { en } from '@/shared/i18n/en';

import type { PublicHospital } from '../types/public-hospital';
import { HospitalCard } from './HospitalCard';

const hospital = {
  hospital_id: '10000000-0000-4000-8000-000000000001',
  slug: 'sylhet-osmani',
  name_bn: 'সিলেট ওসমানী',
  name_en: 'Sylhet Osmani',
  helpline: '16263',
  helpline_verified_at: '2026-11-24T18:30:00+00:00',
  is_demo: false,
  updated_at: '2026-11-24T18:30:00+00:00',
} satisfies PublicHospital;

afterEach(cleanup);

describe('HospitalCard', () => {
  it.each([
    ['bn', bn],
    ['en', en],
  ] as const)('shows a verified helpline as text inside the card link in %s', (locale, text) => {
    render(<HospitalCard hospital={hospital} locale={locale} messages={text.hospitals} />);

    const link = screen.getByRole('link');

    expect(screen.getByText(`${text.hospitals.helpline}:`, { exact: false }).textContent).toBe(
      `${text.hospitals.helpline}: 16263`,
    );
    expect(link.querySelectorAll('a')).toHaveLength(0);
    expect(link.textContent).toContain('16263');
  });

  it.each([
    { ...hospital, is_demo: true },
    { ...hospital, helpline: null, helpline_verified_at: null },
    { ...hospital, helpline_verified_at: null },
  ])('hides a helpline patients should not call: %j', (entry) => {
    render(<HospitalCard hospital={entry} locale="en" messages={en.hospitals} />);

    expect(screen.queryByText(/Helpline/)).toBeNull();
    expect(screen.getByRole('link').textContent).not.toContain('16263');
  });
});
