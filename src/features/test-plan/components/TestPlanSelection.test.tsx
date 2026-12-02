// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { testPlanBn } from '@/shared/i18n/test-plan.bn';
import { testPlanEn } from '@/shared/i18n/test-plan.en';

import { TestPlanProvider } from '../TestPlanProvider';
import { TestPlanSelection } from './TestPlanSelection';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';

describe('test plan selection controls', () => {
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
  });

  it('adds and removes the current test', async () => {
    const user = userEvent.setup();

    render(
      <TestPlanProvider>
        <TestPlanSelection hospitalId={hospitalId} testId={firstTestId} locale="en" />
      </TestPlanProvider>,
    );

    await user.click(screen.getByRole('button', { name: testPlanEn.add }));

    expect(screen.getByText(`${testPlanEn.selectedCount} 1`)).toBeDefined();

    await user.click(screen.getByRole('button', { name: testPlanEn.remove }));

    expect(screen.getByText(`${testPlanEn.selectedCount} 0`)).toBeDefined();
    expect(screen.getByRole('button', { name: testPlanEn.add })).toBeDefined();
  });

  it('keeps selected tests when the displayed test changes', async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <TestPlanProvider>
        <TestPlanSelection hospitalId={hospitalId} testId={firstTestId} locale="en" />
      </TestPlanProvider>,
    );

    await user.click(screen.getByRole('button', { name: testPlanEn.add }));

    rerender(
      <TestPlanProvider>
        <TestPlanSelection hospitalId={hospitalId} testId={secondTestId} locale="en" />
      </TestPlanProvider>,
    );

    await user.click(screen.getByRole('button', { name: testPlanEn.add }));

    expect(screen.getByText(`${testPlanEn.selectedCount} 2`)).toBeDefined();

    rerender(
      <TestPlanProvider>
        <TestPlanSelection hospitalId={hospitalId} testId={firstTestId} locale="en" />
      </TestPlanProvider>,
    );

    expect(screen.getByRole('button', { name: testPlanEn.remove })).toBeDefined();
    expect(screen.getByText(`${testPlanEn.selectedCount} 2`)).toBeDefined();
  });

  it('preserves the plan when clearing is cancelled', async () => {
    const user = userEvent.setup();

    render(
      <TestPlanProvider>
        <TestPlanSelection hospitalId={hospitalId} testId={firstTestId} locale="en" />
      </TestPlanProvider>,
    );

    await user.click(screen.getByRole('button', { name: testPlanEn.add }));
    await user.click(screen.getByRole('button', { name: testPlanEn.clear }));

    expect(screen.getByText(testPlanEn.confirmClear)).toBeDefined();

    await user.click(screen.getByRole('button', { name: testPlanEn.cancel }));

    expect(screen.getByText(`${testPlanEn.selectedCount} 1`)).toBeDefined();
    expect(screen.getByRole('button', { name: testPlanEn.remove })).toBeDefined();
    expect(screen.queryByText(testPlanEn.confirmClear)).toBeNull();
  });

  it('requires explicit clearing before selecting another hospital', async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <TestPlanProvider>
        <TestPlanSelection hospitalId={hospitalId} testId={firstTestId} locale="en" />
      </TestPlanProvider>,
    );

    await user.click(screen.getByRole('button', { name: testPlanEn.add }));

    rerender(
      <TestPlanProvider>
        <TestPlanSelection hospitalId={otherHospitalId} testId={secondTestId} locale="en" />
      </TestPlanProvider>,
    );

    expect(screen.getByText(testPlanEn.otherHospital)).toBeDefined();
    expect(screen.getByRole('button', { name: testPlanEn.add }).hasAttribute('disabled')).toBe(
      true,
    );

    await user.click(screen.getByRole('button', { name: testPlanEn.clear }));
    await user.click(screen.getByRole('button', { name: testPlanEn.confirm }));

    expect(screen.getByText(`${testPlanEn.selectedCount} 0`)).toBeDefined();
    expect(screen.queryByText(testPlanEn.otherHospital)).toBeNull();
    expect(screen.getByRole('button', { name: testPlanEn.add }).hasAttribute('disabled')).toBe(
      false,
    );

    await user.click(screen.getByRole('button', { name: testPlanEn.add }));

    expect(screen.getByRole('button', { name: testPlanEn.remove })).toBeDefined();
    expect(screen.getByText(`${testPlanEn.selectedCount} 1`)).toBeDefined();
  });

  it('renders Bangla controls and localized selection counts', async () => {
    const user = userEvent.setup();

    render(
      <TestPlanProvider>
        <TestPlanSelection hospitalId={hospitalId} testId={firstTestId} locale="bn" />
      </TestPlanProvider>,
    );

    await user.click(screen.getByRole('button', { name: testPlanBn.add }));

    expect(screen.getByRole('button', { name: testPlanBn.remove })).toBeDefined();
    expect(
      screen.getByText(`${testPlanBn.selectedCount} ${new Intl.NumberFormat('bn').format(1)}`),
    ).toBeDefined();
    expect(screen.getByText(testPlanBn.temporaryNotice)).toBeDefined();
  });
});
