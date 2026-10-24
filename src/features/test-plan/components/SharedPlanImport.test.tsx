// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { planSharingConfig } from '@/shared/config/plan-sharing';
import { getPlanImportMessages } from '@/shared/i18n/get-plan-import-messages';

import { useTestPlan } from '../hooks/use-test-plan';
import {
  loadSharedPlanPreview,
  type SharedPlanPreview,
} from '../services/load-shared-plan-preview';
import { encodeSharedPlanFragment } from '../utils/shared-plan-fragment';
import { SharedPlanImport } from './SharedPlanImport';

vi.mock('../hooks/use-test-plan', () => ({
  useTestPlan: vi.fn(),
}));

vi.mock('../services/load-shared-plan-preview', () => ({
  loadSharedPlanPreview: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';
const existingTestId = '40000000-0000-4000-8000-000000000002';

const messages = getPlanImportMessages('en');
const previewMock = vi.mocked(loadSharedPlanPreview);
const planMock = vi.mocked(useTestPlan);
const dispatch = vi.fn();
const onFinished = vi.fn();

const preview: SharedPlanPreview = {
  plan: {
    version: planSharingConfig.version,
    hospitalId,
    testIds: [testId],
  },
  tests: [
    {
      test_id: testId,
      hospital_id: hospitalId,
      name_bn: 'সিবিসি — ডেমো',
      name_en: 'CBC — Demo',
    },
  ],
};

function openSharedLink() {
  const fragment = encodeSharedPlanFragment(preview.plan);

  if (fragment === null) {
    throw new Error('Invalid test fixture');
  }

  window.history.replaceState(null, '', `/plan${fragment}`);

  return fragment;
}

function renderImport() {
  return render(<SharedPlanImport locale="en" onFinished={onFinished} />);
}

describe('SharedPlanImport', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/plan');

    dispatch.mockReset();
    onFinished.mockReset();
    planMock.mockReset();
    previewMock.mockReset();

    planMock.mockReturnValue({
      state: {
        hospitalId,
        testIds: [existingTestId],
      },
      dispatch,
    });

    previewMock.mockResolvedValue(preview);
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('does not request a preview when no fragment exists', () => {
    renderImport();

    expect(screen.queryByText(messages.title)).toBeNull();
    expect(previewMock).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('rejects an invalid link without requesting test information', async () => {
    const user = userEvent.setup();

    window.history.replaceState(null, '', '/plan#plan=invalid');

    renderImport();

    expect(screen.getByText(messages.invalid)).toBeDefined();
    expect(previewMock).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(window.location.hash).toBe('');
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('shows the preview without automatically replacing the current selection', async () => {
    openSharedLink();
    renderImport();

    expect(await screen.findByText('CBC — Demo')).toBeDefined();
    expect(screen.getByText('সিবিসি — ডেমো')).toBeDefined();
    expect(screen.getByText(messages.replacement)).toBeDefined();

    expect(previewMock).toHaveBeenCalledWith(preview.plan, expect.any(AbortSignal));

    expect(dispatch).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it('replaces the selection only after confirmation and removes the fragment', async () => {
    const user = userEvent.setup();

    openSharedLink();
    renderImport();

    await screen.findByText('CBC — Demo');

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(dispatch).toHaveBeenCalledExactlyOnceWith({
      type: 'replace',
      plan: preview.plan,
    });

    expect(window.location.hash).toBe('');
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(messages.title)).toBeNull();
  });

  it('dismisses a loaded preview without changing the current selection', async () => {
    const user = userEvent.setup();

    openSharedLink();
    renderImport();

    await screen.findByText('CBC — Demo');

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(dispatch).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('offers retry after verification fails and does not allow premature confirmation', async () => {
    const user = userEvent.setup();

    previewMock.mockRejectedValueOnce(new Error('TEST_UNAVAILABLE')).mockResolvedValueOnce(preview);

    openSharedLink();
    renderImport();

    expect(await screen.findByText(messages.unavailable)).toBeDefined();

    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();

    expect(dispatch).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.retry }));

    expect(await screen.findByText('CBC — Demo')).toBeDefined();
    expect(previewMock).toHaveBeenCalledTimes(2);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('aborts a pending preview when dismissed and ignores its late response', async () => {
    const user = userEvent.setup();
    let resolvePreview: ((value: SharedPlanPreview) => void) | undefined;

    previewMock.mockImplementation(
      () =>
        new Promise<SharedPlanPreview>((resolve) => {
          resolvePreview = resolve;
        }),
    );

    openSharedLink();
    renderImport();

    await waitFor(() => {
      expect(previewMock).toHaveBeenCalledTimes(1);
    });

    const signal = previewMock.mock.calls[0]?.[1];

    expect(signal?.aborted).toBe(false);
    expect(screen.getByText(messages.loading)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      resolvePreview?.(preview);
    });

    expect(screen.queryByText('CBC — Demo')).toBeNull();
    expect(dispatch).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
  });

  it('discards an old pending preview when the URL fragment changes', async () => {
    let resolvePreview: ((value: SharedPlanPreview) => void) | undefined;

    previewMock.mockImplementation(
      () =>
        new Promise<SharedPlanPreview>((resolve) => {
          resolvePreview = resolve;
        }),
    );

    openSharedLink();
    renderImport();

    await waitFor(() => {
      expect(previewMock).toHaveBeenCalledTimes(1);
    });

    const signal = previewMock.mock.calls[0]?.[1];

    act(() => {
      window.history.replaceState(null, '', '/plan#plan=invalid-new-link');
      window.dispatchEvent(new Event('hashchange'));
    });

    expect(signal?.aborted).toBe(true);
    expect(screen.getByText(messages.invalid)).toBeDefined();

    await act(async () => {
      resolvePreview?.(preview);
    });

    expect(screen.queryByText('CBC — Demo')).toBeNull();
    expect(dispatch).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#plan=invalid-new-link');
  });
});
