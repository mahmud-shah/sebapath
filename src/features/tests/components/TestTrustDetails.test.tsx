// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { testTrustBn } from '@/shared/i18n/test-trust.bn';
import { testTrustEn } from '@/shared/i18n/test-trust.en';

import { TestHelplineDetails } from './TestHelplineDetails';
import { TestPaymentDetails } from './TestPaymentDetails';
import { TestPriceDetails } from './TestPriceDetails';

const preferences = vi.hoisted(() => ({
  locale: 'bn' as 'bn' | 'en',
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({
    locale: preferences.locale,
  }),
}));

type PriceInput = Parameters<typeof TestPriceDetails>[0]['test'];
type HospitalInput = NonNullable<Parameters<typeof TestHelplineDetails>[0]['hospital']>;
type PaymentRoomInput = NonNullable<Parameters<typeof TestPaymentDetails>[0]['room']>;

const price: PriceInput = {
  cost_type: 'paid',
  cost_amount: 100,
  price_source: 'Synthetic price source',
  price_verified_at: '2026-10-21T10:00:00+06:00',
};

const hospital: HospitalInput = {
  hospital_id: '10000000-0000-4000-8000-000000000001',
  name_bn: 'নমুনা হাসপাতাল',
  name_en: 'Synthetic hospital',
  is_demo: false,
  helpline: '12345',
  helpline_verified_at: '2026-10-21T10:00:00+06:00',
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  updated_at: '2026-10-21T00:00:00+00:00',
};

const paymentRoom: PaymentRoomInput = {
  room_id: '30000000-0000-4000-8000-000000000004',
  name_bn: 'নমুনা কাউন্টার',
  name_en: 'Synthetic counter',
  building_name_bn: 'নমুনা ভবন',
  building_name_en: 'Synthetic building',
  floor_number: 0,
  floor_label_bn: 'নিচতলা',
  floor_label_en: 'Ground floor',
  room_number: 'TEST-PAY',
  landmark_bn: null,
  landmark_en: null,
  directions_bn: 'নমুনা প্রবেশপথ → নমুনা কাউন্টার',
  directions_en: 'Synthetic entrance → Synthetic counter',
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  updated_at: '2026-10-21T00:00:00+00:00',
};

describe('test trust sections', () => {
  beforeEach(() => {
    preferences.locale = 'bn';
  });

  afterEach(() => {
    cleanup();
  });

  it('does not describe an unknown price as free', () => {
    render(
      <TestPriceDetails
        test={{
          ...price,
          cost_type: null,
          cost_amount: null,
          price_source: null,
          price_verified_at: null,
        }}
        isDemo={false}
      />,
    );

    expect(screen.getByText(testTrustBn.unknownPrice)).toBeDefined();
    expect(screen.queryByText(testTrustBn.free)).toBeNull();
    expect(screen.queryByText(testTrustBn.verifiedPrice)).toBeNull();
  });

  it('does not display demo prices as verified', () => {
    render(<TestPriceDetails test={price} isDemo />);

    expect(screen.getByText(testTrustBn.demoPrice)).toBeDefined();
    expect(screen.queryByText(testTrustBn.verifiedPrice)).toBeNull();
    expect(screen.queryByText(price.price_source ?? '')).toBeNull();
  });

  it('displays an explicitly verified free price', () => {
    render(
      <TestPriceDetails
        test={{
          ...price,
          cost_type: 'free',
          cost_amount: 0,
        }}
        isDemo={false}
      />,
    );

    expect(screen.getByText(testTrustBn.free)).toBeDefined();
    expect(screen.getByText(testTrustBn.verifiedPrice)).toBeDefined();
  });

  it('warns when a recorded amount is unverified', () => {
    render(
      <TestPriceDetails
        test={{
          ...price,
          price_verified_at: null,
        }}
        isDemo={false}
      />,
    );

    expect(screen.getByText(testTrustBn.unverifiedPrice)).toBeDefined();
    expect(screen.getByText(testTrustBn.unverifiedDescription)).toBeDefined();
    expect(screen.queryByText(testTrustBn.verifiedPrice)).toBeNull();
  });

  it('shows the source and verification date for a verified price', () => {
    const { container } = render(<TestPriceDetails test={price} isDemo={false} />);

    expect(screen.getByText('Synthetic price source')).toBeDefined();
    expect(container.querySelector('time')?.getAttribute('datetime')).toBe(price.price_verified_at);
  });

  it('shows the payment counter, ground floor, and directions', () => {
    render(<TestPaymentDetails room={paymentRoom} />);

    expect(screen.getByText('নমুনা কাউন্টার')).toBeDefined();
    expect(screen.getByText('নিচতলা')).toBeDefined();
    expect(screen.getByText('TEST-PAY')).toBeDefined();
    expect(screen.getByText('নমুনা প্রবেশপথ → নমুনা কাউন্টার')).toBeDefined();
  });

  it('explains when the payment location is unavailable', () => {
    render(<TestPaymentDetails room={null} />);

    expect(screen.getByText(testTrustBn.paymentUnknown)).toBeDefined();
  });

  it('provides a call link for a verified helpline', () => {
    render(<TestHelplineDetails hospital={hospital} />);

    const link = screen.getByRole('link', {
      name: /12345/,
    });

    expect(link.getAttribute('href')).toBe('tel:12345');
  });

  it('does not provide a call link for a demo hospital', () => {
    render(
      <TestHelplineDetails
        hospital={{
          ...hospital,
          is_demo: true,
        }}
      />,
    );

    expect(screen.getByText(testTrustBn.helplineDemo)).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('does not provide a call link for an unverified helpline', () => {
    render(
      <TestHelplineDetails
        hospital={{
          ...hospital,
          helpline_verified_at: null,
        }}
      />,
    );

    expect(screen.getByText(testTrustBn.helplineUnknown)).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('renders English payment information when English is selected', () => {
    preferences.locale = 'en';

    render(<TestPaymentDetails room={paymentRoom} />);

    expect(screen.getByText(testTrustEn.paymentHeading)).toBeDefined();
    expect(screen.getByText('Synthetic counter').getAttribute('lang')).toBe('en');
    expect(screen.getByText('Ground floor')).toBeDefined();
  });
});
