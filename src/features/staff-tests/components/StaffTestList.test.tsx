// @vitest-environment jsdom

import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffTestsMessages } from '@/shared/i18n/get-staff-tests-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffTests } from '../services/fetch-staff-tests';
import type { StaffTest } from '../types/staff-test';
import type { StaffTestsResult } from '../types/staff-tests-result';
import { StaffTestList } from './StaffTestList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-tests', () => ({
  fetchStaffTests: vi.fn(),
}));

const fetchMock = vi.mocked(fetchStaffTests);
const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';

const baseTest: StaffTest = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  payment_room_id: null,
  slug: 'blood-test',
  name_bn: 'রক্ত পরীক্ষা',
  name_en: 'Blood Test',
  explanation_bn: 'রক্তের নমুনা নেওয়া হয়।',
  explanation_en: 'A blood sample is taken.',
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  fasting_required: null,
  token_required: null,
  appointment_required: null,
  cost_type: 'paid',
  cost_amount: 150,
  price_source: 'Fee list 2026',
  price_verified_at: '2026-01-01T00:00:00.123456+00:00',
  is_active: true,
  revision: 3,
};

const tests: StaffTest[] = [
  baseTest,
  {
    ...baseTest,
    test_id: '40000000-0000-4000-8000-000000000002',
    slug: 'x-ray',
    name_bn: 'এক্স-রে',
    name_en: 'X-ray',
    cost_type: 'subsidized',
    cost_amount: null,
    price_source: null,
    price_verified_at: null,
  },
  {
    ...baseTest,
    test_id: '40000000-0000-4000-8000-000000000003',
    slug: 'urine-test',
    name_bn: 'প্রস্রাব পরীক্ষা',
    name_en: 'Urine Test',
    cost_type: 'free',
    cost_amount: 0,
    price_source: null,
    price_verified_at: null,
  },
  {
    ...baseTest,
    test_id: '40000000-0000-4000-8000-000000000004',
    slug: 'ecg',
    name_bn: 'ইসিজি',
    name_en: 'ECG',
    cost_type: null,
    cost_amount: null,
    price_source: null,
    price_verified_at: null,
    is_active: false,
  },
];

function resolved(): StaffTestsResult {
  return {
    status: 'resolved',
    data: { user_id: userId, hospital_id: hospitalId, tests },
  };
}

function amount(locale: Locale, value: number) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'BDT',
    maximumFractionDigits: 2,
  })
    .format(value)
    .replace(/\s/g, ' ');
}

function item(name: string) {
  const element = screen.getByText(name).closest('li');

  if (!element) {
    throw new Error(`No list item for ${name}`);
  }

  return within(element);
}

describe('StaffTestList', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(resolved());
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading while the request is pending', () => {
    fetchMock.mockReturnValue(new Promise<StaffTestsResult>(() => {}));

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(screen.getByRole('status').textContent).toBe(getStaffTestsMessages('en').loading);
    expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('true');
    expect(fetchMock).toHaveBeenCalledWith(userId, { hospitalId }, expect.any(AbortSignal));
  });

  it.each(['bn', 'en'] as const)('shows both test names in %s', async (locale) => {
    preferences.locale = locale;

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await screen.findByText('Blood Test');

    expect(screen.getByText('রক্ত পরীক্ষা')).toBeDefined();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByRole('region').getAttribute('aria-busy')).toBe('false');
    expect(
      screen.getByText(locale === 'bn' ? 'রক্ত পরীক্ষা' : 'Blood Test').getAttribute('lang'),
    ).toBe(locale);
    expect(
      screen.getByText(locale === 'bn' ? 'Blood Test' : 'রক্ত পরীক্ষা').getAttribute('lang'),
    ).toBe(locale === 'bn' ? 'en' : 'bn');
  });

  it.each(['bn', 'en'] as const)(
    'describes each price and its verification in %s',
    async (locale) => {
      preferences.locale = locale;
      const messages = getStaffTestsMessages(locale);
      const name = (test: StaffTest) => (locale === 'bn' ? test.name_bn : test.name_en);

      render(
        <StaffTestList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      await screen.findByText('Blood Test');

      const [paid, subsidized, free, unpriced] = tests.map((test) => item(name(test)));

      expect(paid?.getByText(`${messages.paid}, ${amount(locale, 150)}`)).toBeDefined();
      expect(paid?.getByText(messages.verifiedPrice).getAttribute('data-tone')).toBe('success');
      expect(paid?.getByText(messages.active)).toBeDefined();

      expect(subsidized?.getByText(`${messages.subsidized}, ${messages.noAmount}`)).toBeDefined();
      expect(subsidized?.queryByText(messages.verifiedPrice)).toBeNull();
      expect(subsidized?.queryByText(messages.unverifiedPrice)).toBeNull();

      expect(free?.getByText(messages.free)).toBeDefined();
      expect(free?.getByText(messages.unverifiedPrice).getAttribute('data-tone')).toBe('warning');

      expect(unpriced?.getByText(messages.noPrice)).toBeDefined();
      expect(unpriced?.queryByText(messages.unverifiedPrice)).toBeNull();
      expect(unpriced?.getByText(messages.inactive)).toBeDefined();
    },
  );

  it('shows amounts with paisa', async () => {
    fetchMock.mockResolvedValue({
      status: 'resolved',
      data: {
        user_id: userId,
        hospital_id: hospitalId,
        tests: [{ ...baseTest, cost_amount: 50.5 }],
      },
    });

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(`Paid, ${amount('en', 50.5)}`)).toBeDefined();
  });

  it('shows an empty result', async () => {
    fetchMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospital_id: hospitalId, tests: [] },
    });

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffTestsMessages('en').empty)).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('retries after a failed request', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce({ status: 'unavailable' });

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', {
        name: getStaffTestsMessages('en').retry,
      }),
    );

    expect(await screen.findByText('Blood Test')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    'invalid',
    'signed-out',
    'mfa-required',
    'account-unavailable',
    'forbidden',
    'hospital-not-found',
  ] as const)('offers an account recheck for %s', async (status) => {
    const user = userEvent.setup();
    const onCheckState = vi.fn();
    fetchMock.mockResolvedValue({ status });

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(await screen.findByText(getStaffTestsMessages('en')[status])).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();

    await user.click(
      screen.getByRole('button', {
        name: getStaffTestsMessages('en').checkAccess,
      }),
    );

    expect(onCheckState).toHaveBeenCalledOnce();
  });

  it('handles an unexpected rejection', async () => {
    fetchMock.mockRejectedValue(new Error('Network failure'));

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    expect(await screen.findByText(getStaffTestsMessages('en').unavailable)).toBeDefined();
  });

  it('changes language without fetching again', async () => {
    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText('Blood Test');
    preferences.locale = 'bn';

    rerender(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    expect(
      screen.getByRole('heading', { name: getStaffTestsMessages('bn').heading }),
    ).toBeDefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each([
    ['hospital', userId, otherHospitalId],
    ['account', otherUserId, hospitalId],
  ] as const)(
    'clears loaded data immediately after a %s change',
    async (_kind, nextUser, nextHospital) => {
      const onCheckState = vi.fn();
      const { rerender } = render(
        <StaffTestList
          canDelete={false}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={onCheckState}
        />,
      );

      await screen.findByText('Blood Test');
      const oldSignal = fetchMock.mock.calls[0]?.[2];
      fetchMock.mockReturnValue(new Promise<StaffTestsResult>(() => {}));

      rerender(
        <StaffTestList
          canDelete={false}
          userId={nextUser}
          hospitalId={nextHospital}
          onCheckState={onCheckState}
        />,
      );

      expect(oldSignal?.aborted).toBe(true);
      expect(screen.queryByText('Blood Test')).toBeNull();
      expect(screen.getByRole('status').textContent).toBe(getStaffTestsMessages('en').loading);
    },
  );

  it('ignores a previous hospital response after switching hospitals', async () => {
    let complete: ((result: StaffTestsResult) => void) | undefined;

    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise<StaffTestsResult>((resolve) => {
            complete = resolve;
          }),
      )
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: otherHospitalId, tests: [] },
      });

    const onCheckState = vi.fn();
    const { rerender } = render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={onCheckState}
      />,
    );

    const oldSignal = fetchMock.mock.calls[0]?.[2];

    rerender(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={otherHospitalId}
        onCheckState={onCheckState}
      />,
    );

    await screen.findByText(getStaffTestsMessages('en').empty);

    await act(async () => {
      complete?.(resolved());
    });

    expect(oldSignal?.aborted).toBe(true);
    expect(screen.queryByText('Blood Test')).toBeNull();
  });

  it('cancels on unmount and ignores a late response', async () => {
    let complete: ((result: StaffTestsResult) => void) | undefined;

    fetchMock.mockImplementation(
      () =>
        new Promise<StaffTestsResult>((resolve) => {
          complete = resolve;
        }),
    );

    const { unmount } = render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    const signal = fetchMock.mock.calls[0]?.[2];
    unmount();

    await act(async () => {
      complete?.(resolved());
    });

    expect(signal?.aborted).toBe(true);
    expect(screen.queryByRole('region')).toBeNull();
  });
});
