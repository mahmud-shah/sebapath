import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { publicApiConfig } from '@/shared/config/public-api';

import type { PlanLocationRecord } from '../utils/plan-location.schema';
import { fetchPlanLocations } from './fetch-plan-locations';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';
const roomId = '30000000-0000-4000-8000-000000000001';
const otherRoomId = '30000000-0000-4000-8000-000000000002';

const fetchMock = vi.fn<typeof fetch>();

function makeRecord(testId = firstTestId): PlanLocationRecord {
  return {
    test_id: testId,
    hospital_id: hospitalId,
    name_bn: 'পরীক্ষা — ডেমো',
    name_en: 'Test — Demo',
    room_id: roomId,
    hospital: {
      hospital_id: hospitalId,
      is_demo: true,
    },
    room: {
      room_id: roomId,
      name_bn: 'পরীক্ষার কক্ষ',
      name_en: 'Test room',
      building_name_bn: null,
      building_name_en: null,
      floor_number: null,
      floor_label_bn: null,
      floor_label_en: null,
      room_number: null,
      directions_bn: null,
      directions_en: null,
    },
  };
}

function respond(data: unknown) {
  return Response.json({ data });
}

describe('fetchPlanLocations', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads unique selected tests in order and preserves location data', async () => {
    const first = makeRecord();
    const second = makeRecord(secondTestId);

    fetchMock.mockResolvedValueOnce(respond(first)).mockResolvedValueOnce(respond(second));

    const result = await fetchPlanLocations(
      hospitalId,
      [firstTestId, secondTestId, firstTestId],
      new AbortController().signal,
    );

    expect(result).toEqual({
      sources: [first, second],
      failedTestIds: [],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${publicApiConfig.hospitalsPath}/${hospitalId}/tests/${firstTestId}`,
      `${publicApiConfig.hospitalsPath}/${hospitalId}/tests/${secondTestId}`,
    ]);
  });

  it('preserves missing room information without inventing a location', async () => {
    const record = {
      ...makeRecord(),
      room: null,
    };

    fetchMock.mockResolvedValueOnce(respond(record));

    const result = await fetchPlanLocations(
      hospitalId,
      [firstTestId],
      new AbortController().signal,
    );

    expect(result).toEqual({
      sources: [record],
      failedTestIds: [],
    });
  });

  it.each([
    {
      name: 'a different test',
      record: {
        ...makeRecord(),
        test_id: secondTestId,
      },
    },
    {
      name: 'a mismatched nested hospital',
      record: {
        ...makeRecord(),
        hospital: {
          hospital_id: otherHospitalId,
          is_demo: true,
        },
      },
    },
    {
      name: 'a mismatched assigned room',
      record: {
        ...makeRecord(),
        room_id: otherRoomId,
      },
    },
  ])('rejects a response containing $name', async ({ record }) => {
    fetchMock.mockResolvedValueOnce(respond(record));

    const result = await fetchPlanLocations(
      hospitalId,
      [firstTestId],
      new AbortController().signal,
    );

    expect(result).toEqual({
      sources: [],
      failedTestIds: [firstTestId],
    });
  });

  it('retains successful records when another request fails', async () => {
    const second = makeRecord(secondTestId);

    fetchMock
      .mockResolvedValueOnce(Response.json({ error: { code: 'TEST_NOT_FOUND' } }, { status: 404 }))
      .mockResolvedValueOnce(respond(second));

    const result = await fetchPlanLocations(
      hospitalId,
      [firstTestId, secondTestId],
      new AbortController().signal,
    );

    expect(result).toEqual({
      sources: [second],
      failedTestIds: [firstTestId],
    });
  });

  it('makes no requests for an empty selection', async () => {
    const result = await fetchPlanLocations(hospitalId, [], new AbortController().signal);

    expect(result).toEqual({
      sources: [],
      failedTestIds: [],
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('makes no requests when already cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      fetchPlanLocations(hospitalId, [firstTestId], controller.signal),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stops loading further tests when cancelled during a request', async () => {
    const controller = new AbortController();

    fetchMock.mockImplementationOnce(async () => {
      controller.abort();
      return respond(makeRecord());
    });

    await expect(
      fetchPlanLocations(hospitalId, [firstTestId, secondTestId], controller.signal),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
