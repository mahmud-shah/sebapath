// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { testPlanConfig } from '@/shared/config/test-plan';

import { useTestPlan } from './hooks/use-test-plan';
import { TestPlanProvider } from './TestPlanProvider';

const hospitalId = '10000000-0000-4000-8000-00000000000a';
const firstTestId = '40000000-0000-4000-8000-00000000000a';
const secondTestId = '40000000-0000-4000-8000-00000000000b';

function Probe() {
  const { state, dispatch } = useTestPlan();

  return (
    <>
      <output>{state.hospitalId === null ? 'empty' : state.testIds.join(',')}</output>
      <button onClick={() => dispatch({ type: 'add', hospitalId, testId: firstTestId })}>
        first
      </button>
      <button onClick={() => dispatch({ type: 'add', hospitalId, testId: secondTestId })}>
        second
      </button>
      <button onClick={() => dispatch({ type: 'clear' })}>clear</button>
    </>
  );
}

const tree = (
  <TestPlanProvider>
    <Probe />
  </TestPlanProvider>
);

function shown() {
  return screen.getByRole('status').textContent;
}

function storedValue() {
  return window.sessionStorage.getItem(testPlanConfig.storageKey);
}

function storePlan(testIds: string[]) {
  window.sessionStorage.setItem(testPlanConfig.storageKey, JSON.stringify({ hospitalId, testIds }));
}

describe('TestPlanProvider', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('starts empty when nothing is stored', () => {
    render(tree);

    expect(shown()).toBe('empty');
    expect(storedValue()).toBeNull();
  });

  it('restores the plan stored for this tab', () => {
    storePlan([secondTestId, firstTestId]);

    render(tree);

    expect(shown()).toBe(`${secondTestId},${firstTestId}`);
  });

  it('hydrates server HTML without a mismatch and then shows the stored plan', async () => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(tree);
    document.body.append(container);
    storePlan([firstTestId]);
    const consoleError = vi.spyOn(console, 'error');

    expect(container.querySelector('output')?.textContent).toBe('empty');

    const root = await act(async () => hydrateRoot(container, tree));

    expect(container.querySelector('output')?.textContent).toBe(firstTestId);
    expect(consoleError).not.toHaveBeenCalled();

    act(() => root.unmount());
  });

  it('ignores an invalid stored plan', () => {
    window.sessionStorage.setItem(testPlanConfig.storageKey, '{"hospitalId":"x"}');

    render(tree);

    expect(shown()).toBe('empty');
  });

  it('stores each change and removes the plan when it is cleared', () => {
    render(tree);

    fireEvent.click(screen.getByRole('button', { name: 'first' }));
    fireEvent.click(screen.getByRole('button', { name: 'second' }));

    expect(shown()).toBe(`${firstTestId},${secondTestId}`);
    expect(JSON.parse(storedValue() ?? '')).toEqual({
      hospitalId,
      testIds: [firstTestId, secondTestId],
    });

    fireEvent.click(screen.getByRole('button', { name: 'clear' }));

    expect(shown()).toBe('empty');
    expect(storedValue()).toBeNull();
  });

  it('keeps working in memory when storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });

    render(tree);
    fireEvent.click(screen.getByRole('button', { name: 'first' }));

    expect(shown()).toBe(firstTestId);
  });

  it('keeps working in memory when storage is full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });

    render(tree);
    fireEvent.click(screen.getByRole('button', { name: 'first' }));

    expect(shown()).toBe(firstTestId);
  });
});
