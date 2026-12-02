import { describe, expect, it } from 'vitest';

import { testPlanConfig } from '@/shared/config/test-plan';

import { readStoredTestPlan, writeStoredTestPlan } from './stored-test-plan';

const hospitalId = '10000000-0000-4000-8000-00000000000a';
const firstTestId = '40000000-0000-4000-8000-00000000000a';
const secondTestId = '40000000-0000-4000-8000-00000000000b';

function storage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));

  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

function stored(value: unknown) {
  return storage({ [testPlanConfig.storageKey]: JSON.stringify(value) });
}

function testIds(count: number) {
  return Array.from(
    { length: count },
    (_, index) => `40000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`,
  );
}

describe('readStoredTestPlan', () => {
  it('returns nothing when no plan is stored', () => {
    expect(readStoredTestPlan(storage())).toBeNull();
  });

  it('reads a stored plan and normalizes its IDs', () => {
    expect(
      readStoredTestPlan(
        stored({
          hospitalId: hospitalId.toUpperCase(),
          testIds: [secondTestId.toUpperCase(), firstTestId],
        }),
      ),
    ).toEqual({ hospitalId, testIds: [secondTestId, firstTestId] });
  });

  it('reads the largest allowed plan', () => {
    const ids = testIds(testPlanConfig.maxStoredTests);

    expect(readStoredTestPlan(stored({ hospitalId, testIds: ids }))?.testIds).toEqual(ids);
  });

  it.each([
    { name: 'invalid JSON', value: storage({ [testPlanConfig.storageKey]: '{' }) },
    { name: 'null', value: stored(null) },
    { name: 'an array', value: stored([hospitalId, firstTestId]) },
    { name: 'no tests', value: stored({ hospitalId, testIds: [] }) },
    { name: 'no hospital', value: stored({ hospitalId: null, testIds: [firstTestId] }) },
    { name: 'an invalid hospital', value: stored({ hospitalId: 'x', testIds: [firstTestId] }) },
    { name: 'an invalid test', value: stored({ hospitalId, testIds: ['x'] }) },
    {
      name: 'a repeated test',
      value: stored({ hospitalId, testIds: [firstTestId, firstTestId.toUpperCase()] }),
    },
    {
      name: 'too many tests',
      value: stored({ hospitalId, testIds: testIds(testPlanConfig.maxStoredTests + 1) }),
    },
    {
      name: 'an extra field',
      value: stored({ hospitalId, testIds: [firstTestId], ticks: [firstTestId] }),
    },
  ])('ignores $name', ({ value }) => {
    expect(readStoredTestPlan(value)).toBeNull();
  });
});

describe('writeStoredTestPlan', () => {
  it('stores only the hospital and ordered test IDs', () => {
    const target = storage();

    writeStoredTestPlan(target, { hospitalId, testIds: [secondTestId, firstTestId] });

    expect(JSON.parse(target.getItem(testPlanConfig.storageKey) ?? '')).toEqual({
      hospitalId,
      testIds: [secondTestId, firstTestId],
    });
    expect(target.length).toBe(1);
  });

  it('removes the stored plan when the selection is empty', () => {
    const target = stored({ hospitalId, testIds: [firstTestId] });

    writeStoredTestPlan(target, { hospitalId: null, testIds: [] });

    expect(target.getItem(testPlanConfig.storageKey)).toBeNull();
  });

  it('round-trips a plan', () => {
    const target = storage();
    const plan = { hospitalId, testIds: [firstTestId, secondTestId] };

    writeStoredTestPlan(target, plan);

    expect(readStoredTestPlan(target)).toEqual(plan);
  });
});
