// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { planSharingConfig } from '@/shared/config/plan-sharing';
import { getPlanSharingMessages } from '@/shared/i18n/get-plan-sharing-messages';

import { useTestPlan } from '../hooks/use-test-plan';
import type { TestPlanState } from '../types/test-plan-state';
import { PlanShareControls } from './PlanShareControls';

vi.mock('../hooks/use-test-plan', () => ({
  useTestPlan: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';

const messages = getPlanSharingMessages('en');
const planMock = vi.mocked(useTestPlan);
const dispatch = vi.fn();

function setPlan(testIds: readonly string[]) {
  const state: TestPlanState = {
    hospitalId: testIds.length > 0 ? hospitalId : null,
    testIds,
  };

  planMock.mockReturnValue({ state, dispatch });
}

function getLinkField() {
  return screen.getByRole('textbox', {
    name: messages.linkLabel,
  }) as HTMLTextAreaElement;
}

describe('PlanShareControls', () => {
  beforeEach(() => {
    planMock.mockReset();
    dispatch.mockReset();
    setPlan([firstTestId, secondTestId]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('creates a link containing only the version, hospital and selected test IDs', async () => {
    const user = userEvent.setup();

    render(<PlanShareControls locale="en" />);

    expect(screen.queryByRole('textbox')).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.create }));

    const field = getLinkField();
    const url = new URL(field.value);

    expect(url.origin).toBe(window.location.origin);
    expect(url.pathname).toBe('/plan');
    expect(url.search).toBe('');
    expect(url.hash.startsWith(planSharingConfig.fragmentPrefix)).toBe(true);

    const payload: unknown = JSON.parse(
      decodeURIComponent(url.hash.slice(planSharingConfig.fragmentPrefix.length)),
    );

    expect(payload).toEqual({
      version: planSharingConfig.version,
      hospitalId,
      testIds: [firstTestId, secondTestId],
    });

    expect(field.readOnly).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('copies the generated link after the user requests it', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

    render(<PlanShareControls locale="en" />);

    await user.click(screen.getByRole('button', { name: messages.create }));

    expect(writeText).not.toHaveBeenCalled();

    const link = getLinkField().value;

    await user.click(screen.getByRole('button', { name: messages.copy }));

    expect(writeText).toHaveBeenCalledWith(link);
    expect(await screen.findByText(messages.copied)).toBeDefined();
  });

  it('keeps a selectable link available when clipboard access fails', async () => {
    const user = userEvent.setup();

    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new Error('Clipboard permission denied'),
    );

    render(<PlanShareControls locale="en" />);

    await user.click(screen.getByRole('button', { name: messages.create }));
    await user.click(screen.getByRole('button', { name: messages.copy }));

    expect(await screen.findByText(messages.copyFailed)).toBeDefined();

    const field = getLinkField();

    await user.tab();

    expect(document.activeElement).toBe(field);
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(field.value.length);
    expect(field.value).toContain('/plan#plan=');
  });

  it('discards the generated link when the selected tests change', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<PlanShareControls locale="en" />);

    await user.click(screen.getByRole('button', { name: messages.create }));

    expect(getLinkField().value.length).toBeGreaterThan(0);

    setPlan([secondTestId]);
    rerender(<PlanShareControls locale="en" />);

    expect(screen.queryByRole('textbox')).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.create }));

    const url = new URL(getLinkField().value);
    const payload: unknown = JSON.parse(
      decodeURIComponent(url.hash.slice(planSharingConfig.fragmentPrefix.length)),
    );

    expect(payload).toEqual({
      version: planSharingConfig.version,
      hospitalId,
      testIds: [secondTestId],
    });
  });

  it('preserves the generated link when switching language', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<PlanShareControls locale="en" />);

    await user.click(screen.getByRole('button', { name: messages.create }));

    const link = getLinkField().value;

    rerender(<PlanShareControls locale="bn" />);

    const bangla = getPlanSharingMessages('bn');
    const field = screen.getByRole('textbox', {
      name: bangla.linkLabel,
    }) as HTMLTextAreaElement;

    expect(field.value).toBe(link);
    expect(screen.getByRole('button', { name: bangla.copy })).toBeDefined();
    expect(screen.getByText(bangla.privacy)).toBeDefined();
  });

  it('does not generate a truncated link for an oversized plan', () => {
    const testIds = Array.from(
      { length: planSharingConfig.maxTests + 1 },
      (_, index) => `40000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    );

    setPlan(testIds);

    render(<PlanShareControls locale="en" />);

    expect(screen.getByText(messages.unavailable)).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.create })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(dispatch).not.toHaveBeenCalled();
  });
});
