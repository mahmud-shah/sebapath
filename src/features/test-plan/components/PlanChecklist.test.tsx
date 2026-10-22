// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getPlanChecklistMessages } from '@/shared/i18n/get-plan-checklist-messages';

import { fetchPlanChecklist, type PlanChecklistResult } from '../services/fetch-plan-checklist';
import { PlanChecklist } from './PlanChecklist';

vi.mock('../services/fetch-plan-checklist', () => ({
  fetchPlanChecklist: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';
const testIds = [firstTestId, secondTestId];
const itemId = '50000000-0000-4000-8000-000000000001';

const item = {
  item_id: itemId,
  name_bn: 'প্রেসক্রিপশন',
  name_en: 'Prescription',
  description_bn: null,
  description_en: null,
};

const result: PlanChecklistResult = {
  sources: [
    {
      hospital_id: hospitalId,
      test_id: firstTestId,
      name_bn: 'সিবিসি — ডেমো',
      name_en: 'CBC — Demo',
      checklist_links: [{ item_id: itemId, item }],
    },
    {
      hospital_id: hospitalId,
      test_id: secondTestId,
      name_bn: 'ইসিজি — ডেমো',
      name_en: 'ECG — Demo',
      checklist_links: [{ item_id: itemId, item }],
    },
  ],
  failedTestIds: [],
};

const fetchMock = vi.mocked(fetchPlanChecklist);
const messages = getPlanChecklistMessages('en');

function renderChecklist() {
  return render(<PlanChecklist hospitalId={hospitalId} testIds={testIds} locale="en" />);
}

describe('PlanChecklist', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(result);
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading without claiming any items are packed', () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));

    renderChecklist();

    expect(screen.getByText(messages.loading)).toBeDefined();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(`${messages.packed} 0 / 1`)).toBeNull();
  });

  it('shows a shared item once and identifies both tests', async () => {
    renderChecklist();

    await screen.findByRole('checkbox', { name: 'Prescription' });

    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByText('CBC — Demo')).toBeDefined();
    expect(screen.getByText('ECG — Demo')).toBeDefined();
    expect(screen.queryByText(messages.incomplete)).toBeNull();
  });

  it('updates the packed count when checked and unchecked', async () => {
    const user = userEvent.setup();
    renderChecklist();

    const checkbox = await screen.findByRole('checkbox', {
      name: 'Prescription',
    });

    expect(screen.getByText(`${messages.packed} 0 / 1`)).toBeDefined();

    await user.click(checkbox);

    expect((checkbox as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(`${messages.packed} 1 / 1`)).toBeDefined();

    await user.click(checkbox);

    expect((checkbox as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(`${messages.packed} 0 / 1`)).toBeDefined();
  });

  it('keeps the incomplete warning after all available items are packed', async () => {
    const user = userEvent.setup();

    fetchMock.mockResolvedValue({
      sources: result.sources.slice(0, 1),
      failedTestIds: [secondTestId],
    });

    renderChecklist();

    await user.click(await screen.findByRole('checkbox', { name: 'Prescription' }));

    expect(screen.getByText(`${messages.packed} 1 / 1`)).toBeDefined();
    expect(screen.getByText(messages.incomplete)).toBeDefined();
  });

  it('shows missing item information without a completion counter', async () => {
    fetchMock.mockResolvedValue({
      sources: result.sources.map((source) => ({
        ...source,
        checklist_links: [],
      })),
      failedTestIds: [],
    });

    renderChecklist();

    expect(await screen.findByText(messages.empty)).toBeDefined();
    expect(screen.getByText(messages.incomplete)).toBeDefined();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(`${messages.packed} 0 / 0`)).toBeNull();
  });

  it('retries a failed checklist request', async () => {
    const user = userEvent.setup();

    fetchMock.mockRejectedValueOnce(new Error('NETWORK_ERROR')).mockResolvedValueOnce(result);

    renderChecklist();

    expect(await screen.findByText(messages.error)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.retry }));

    expect(await screen.findByRole('checkbox', { name: 'Prescription' })).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('clears packing ticks after reloading the checklist', async () => {
    const user = userEvent.setup();
    renderChecklist();

    await user.click(await screen.findByRole('checkbox', { name: 'Prescription' }));

    await user.click(screen.getByRole('button', { name: messages.retry }));

    const checkbox = await screen.findByRole('checkbox', {
      name: 'Prescription',
    });

    expect((checkbox as HTMLInputElement).checked).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('clears packing ticks when the selected tests change', async () => {
    const user = userEvent.setup();
    const view = renderChecklist();

    await user.click(await screen.findByRole('checkbox', { name: 'Prescription' }));

    fetchMock.mockResolvedValue({
      sources: result.sources.slice(0, 1),
      failedTestIds: [],
    });

    view.rerender(<PlanChecklist hospitalId={hospitalId} testIds={[firstTestId]} locale="en" />);

    const checkbox = await screen.findByRole('checkbox', {
      name: 'Prescription',
    });

    expect((checkbox as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByText('ECG — Demo')).toBeNull();
  });

  it('switches to Bangla without clearing packing ticks', async () => {
    const user = userEvent.setup();
    const view = renderChecklist();

    await user.click(await screen.findByRole('checkbox', { name: 'Prescription' }));

    view.rerender(<PlanChecklist hospitalId={hospitalId} testIds={testIds} locale="bn" />);

    const checkbox = screen.getByRole('checkbox', {
      name: 'প্রেসক্রিপশন',
    });

    expect((checkbox as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(`${getPlanChecklistMessages('bn').packed} ১ / ১`)).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
