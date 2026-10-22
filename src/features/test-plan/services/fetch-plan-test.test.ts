import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchPlanTest } from './fetch-plan-test';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';

const test = {
  hospital_id: hospitalId,
  test_id: testId,
  name_bn: 'সিবিসি — ডেমো',
  name_en: 'CBC — Demo',
};

describe('fetchPlanTest', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads validated test information from the detail endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: test }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchPlanTest(hospitalId, testId, new AbortController().signal);

    expect(result).toEqual(test);
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/hospitals/${hospitalId}/tests/${testId}`,
      expect.objectContaining({
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
      }),
    );
  });

  it.each([
    {
      hospital_id: '10000000-0000-4000-8000-000000000002',
    },
    {
      test_id: '40000000-0000-4000-8000-000000000002',
    },
    {
      name_bn: null,
    },
  ])('rejects mismatched or malformed data: %j', async (override) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ data: { ...test, ...override } })),
    );

    await expect(fetchPlanTest(hospitalId, testId, new AbortController().signal)).rejects.toThrow();
  });

  it('does not send a request when already cancelled', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    controller.abort();

    await expect(fetchPlanTest(hospitalId, testId, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
