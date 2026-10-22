import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchPlanChecklist } from './fetch-plan-checklist';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';

function testData(testId: string) {
  return {
    hospital_id: hospitalId,
    test_id: testId,
    name_bn: 'ডেমো পরীক্ষা',
    name_en: 'Demo test',
    checklist_links: [],
  };
}

describe('fetchPlanChecklist', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads each selected test once and preserves selection order', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: testData(firstTestId) }))
      .mockResolvedValueOnce(Response.json({ data: testData(secondTestId) }));

    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchPlanChecklist(
      hospitalId,
      [firstTestId, firstTestId, secondTestId],
      new AbortController().signal,
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.sources.map((source) => source.test_id)).toEqual([firstTestId, secondTestId]);
    expect(result.failedTestIds).toEqual([]);
  });

  it('keeps successful data when another test request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(Response.json({ data: testData(secondTestId) })),
    );

    const result = await fetchPlanChecklist(
      hospitalId,
      [firstTestId, secondTestId],
      new AbortController().signal,
    );

    expect(result.failedTestIds).toEqual([firstTestId]);
    expect(result.sources).toEqual([testData(secondTestId)]);
  });

  it('reports a mismatched response as failed information', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ data: testData(secondTestId) })),
    );

    const result = await fetchPlanChecklist(
      hospitalId,
      [firstTestId],
      new AbortController().signal,
    );

    expect(result.sources).toEqual([]);
    expect(result.failedTestIds).toEqual([firstTestId]);
  });

  it('makes no requests for an empty selection', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchPlanChecklist(hospitalId, [], new AbortController().signal);

    expect(result).toEqual({ sources: [], failedTestIds: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not start requests after cancellation', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    controller.abort();

    await expect(
      fetchPlanChecklist(hospitalId, [firstTestId], controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stops the remaining requests when cancelled during a request', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockImplementation(async () => {
      controller.abort();
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    });

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      fetchPlanChecklist(hospitalId, [firstTestId, secondTestId], controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
