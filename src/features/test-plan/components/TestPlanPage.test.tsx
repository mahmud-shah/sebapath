// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { en } from '@/shared/i18n/en';
import { getPlanPageMessages } from '@/shared/i18n/get-plan-page-messages';

import { TestPlanProvider } from '../TestPlanProvider';
import { useTestPlan } from '../hooks/use-test-plan';
import { fetchPlanTest } from '../services/fetch-plan-test';
import { TestPlanPage } from './TestPlanPage';

vi.mock('../services/fetch-plan-test', () => ({
  fetchPlanTest: vi.fn(),
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({
    locale: 'en',
    messages: en,
  }),
}));

vi.mock('@/shared/ui/PreferencesControls', () => ({
  PreferencesControls: () => null,
}));

vi.mock('./PlanChecklist', () => ({
  PlanChecklist: () => null,
}));

vi.mock('./PlanLocations', () => ({
  PlanLocations: () => null,
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';
const messages = getPlanPageMessages('en');
const fetchMock = vi.mocked(fetchPlanTest);

const test = {
  hospital_id: hospitalId,
  test_id: testId,
  name_bn: 'সিবিসি — ডেমো',
  name_en: 'CBC — Demo',
};

function Harness() {
  const { dispatch } = useTestPlan();

  return (
    <>
      <button onClick={() => dispatch({ type: 'add', hospitalId, testId })}>Select fixture</button>
      <TestPlanPage />
    </>
  );
}

function renderPlan() {
  return render(
    <TestPlanProvider>
      <Harness />
    </TestPlanProvider>,
  );
}

describe('TestPlanPage', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
  });

  it('shows an empty plan without requesting test information', () => {
    renderPlan();

    expect(screen.getByText(messages.emptyTitle)).toBeDefined();
    expect(screen.getByRole('link', { name: messages.home }).getAttribute('href')).toBe('/');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads a selected test and links to its details', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(test);
    renderPlan();

    await user.click(screen.getByRole('button', { name: 'Select fixture' }));

    expect(await screen.findByRole('heading', { name: test.name_en })).toBeDefined();

    expect(screen.getByRole('link', { name: messages.details }).getAttribute('href')).toBe(
      `/hospitals/${hospitalId}/tests/${testId}`,
    );

    expect(fetchMock).toHaveBeenCalledWith(hospitalId, testId, expect.any(AbortSignal));
  });

  it('removes the last test and returns focus to the heading', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(test);
    renderPlan();

    await user.click(screen.getByRole('button', { name: 'Select fixture' }));

    await user.click(
      await screen.findByRole('button', {
        name: `${messages.remove}: ${test.name_en}`,
      }),
    );

    expect(screen.getByText(messages.emptyTitle)).toBeDefined();
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1, name: messages.title }),
    );
  });

  it('offers retry after failure and displays the recovered test', async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new Error('NETWORK_ERROR')).mockResolvedValueOnce(test);
    renderPlan();

    await user.click(screen.getByRole('button', { name: 'Select fixture' }));

    expect(await screen.findByText(messages.unavailable)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.retry }));

    expect(await screen.findByRole('heading', { name: test.name_en })).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('allows removing a test while its request is pending', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(() => new Promise(() => {}));
    renderPlan();

    await user.click(screen.getByRole('button', { name: 'Select fixture' }));

    expect(await screen.findByText(messages.loading)).toBeDefined();

    await user.click(
      screen.getByRole('button', {
        name: `${messages.remove}: ${messages.item} 1`,
      }),
    );

    expect(screen.getByText(messages.emptyTitle)).toBeDefined();
    expect(fetchMock.mock.calls[0]?.[2].aborted).toBe(true);
  });
});
