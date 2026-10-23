import { beforeEach, describe, expect, it, vi } from 'vitest';

import { planSharingConfig } from '@/shared/config/plan-sharing';

import { fetchPlanTest } from './fetch-plan-test';
import { loadSharedPlanPreview } from './load-shared-plan-preview';

vi.mock('./fetch-plan-test', () => ({
  fetchPlanTest: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';

const plan = {
  version: planSharingConfig.version,
  hospitalId,
  testIds: [firstTestId, secondTestId],
};

const fetchMock = vi.mocked(fetchPlanTest);

function testData(testId: string) {
  return {
    hospital_id: hospitalId,
    test_id: testId,
    name_bn: 'ডেমো পরীক্ষা',
    name_en: 'Demo test',
  };
}

describe('loadSharedPlanPreview', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (_hospitalId, testId) => testData(testId));
  });

  it('loads every test in the shared selection order', async () => {
    const controller = new AbortController();

    const result = await loadSharedPlanPreview(plan, controller.signal);

    expect(result.plan).toEqual(plan);
    expect(result.tests.map((test) => test.test_id)).toEqual([firstTestId, secondTestId]);

    expect(fetchMock).toHaveBeenNthCalledWith(1, hospitalId, firstTestId, controller.signal);
    expect(fetchMock).toHaveBeenNthCalledWith(2, hospitalId, secondTestId, controller.signal);
  });

  it('rejects invalid shared data before requesting any tests', async () => {
    await expect(
      loadSharedPlanPreview({ ...plan, hospitalId: 'invalid' }, new AbortController().signal),
    ).rejects.toThrow();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects the preview when a selected test cannot be loaded', async () => {
    fetchMock
      .mockResolvedValueOnce(testData(firstTestId))
      .mockRejectedValueOnce(new Error('HTTP_ERROR'));

    await expect(loadSharedPlanPreview(plan, new AbortController().signal)).rejects.toThrow(
      'HTTP_ERROR',
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not request tests when already cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(loadSharedPlanPreview(plan, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stops before the next test when cancelled during loading', async () => {
    const controller = new AbortController();

    fetchMock.mockImplementationOnce(async () => {
      controller.abort();
      return testData(firstTestId);
    });

    await expect(loadSharedPlanPreview(plan, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not modify the supplied plan', async () => {
    const input = Object.freeze({
      ...plan,
      testIds: Object.freeze([firstTestId, secondTestId]),
    });

    await loadSharedPlanPreview(input, new AbortController().signal);

    expect(input.testIds).toEqual([firstTestId, secondTestId]);
  });
});
