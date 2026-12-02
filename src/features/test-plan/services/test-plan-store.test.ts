// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';

import { testPlanConfig } from '@/shared/config/test-plan';

import { initialTestPlanState } from '../utils/test-plan-reducer';
import { createTestPlanStore } from './test-plan-store';

const hospitalId = '10000000-0000-4000-8000-00000000000a';
const testId = '40000000-0000-4000-8000-00000000000a';
const add = { type: 'add', hospitalId, testId } as const;

describe('createTestPlanStore', () => {
  afterEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders the server snapshot as an empty plan', () => {
    window.sessionStorage.setItem(
      testPlanConfig.storageKey,
      JSON.stringify({ hospitalId, testIds: [testId] }),
    );

    expect(createTestPlanStore().getServerSnapshot()).toBe(initialTestPlanState);
  });

  it('reads storage once and returns a stable snapshot', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    const store = createTestPlanStore();

    const first = store.getSnapshot();

    expect(store.getSnapshot()).toBe(first);
    expect(first).toBe(initialTestPlanState);
    expect(getItem).toHaveBeenCalledTimes(1);
  });

  it('stores a change and notifies subscribers', () => {
    const store = createTestPlanStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch(add);

    expect(store.getSnapshot()).toEqual({ hospitalId, testIds: [testId] });
    expect(JSON.parse(window.sessionStorage.getItem(testPlanConfig.storageKey) ?? '')).toEqual({
      hospitalId,
      testIds: [testId],
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ignores an action that changes nothing', () => {
    const store = createTestPlanStore();
    const listener = vi.fn();
    store.dispatch(add);
    store.subscribe(listener);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    store.dispatch(add);

    expect(listener).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('stops notifying after unsubscribing', () => {
    const store = createTestPlanStore();
    const listener = vi.fn();

    store.subscribe(listener)();
    store.dispatch(add);

    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps stores separate', () => {
    const first = createTestPlanStore();
    const second = createTestPlanStore();

    second.getSnapshot();
    first.dispatch(add);

    expect(second.getSnapshot()).toBe(initialTestPlanState);
  });

  it('notifies subscribers even when the change cannot be stored', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    const store = createTestPlanStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch(add);

    expect(store.getSnapshot()).toEqual({ hospitalId, testIds: [testId] });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
