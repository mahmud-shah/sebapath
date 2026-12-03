import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { reportsConfig } from '@/shared/config/reports';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

import { listReportRooms } from './list-report-rooms';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-public-supabase-client', () => ({
  createPublicSupabaseClient: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';

const room = {
  room_id: '30000000-0000-4000-8000-000000000001',
  name_bn: 'এক্স-রে',
  name_en: 'X-ray',
  room_number: '12',
};

const calls: Array<[string, ...unknown[]]> = [];
let response: { data: unknown; error: unknown };

function builder() {
  const chain: Record<string, (...args: unknown[]) => unknown> = {};

  for (const method of ['from', 'select', 'eq', 'order', 'limit']) {
    chain[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return chain;
    };
  }

  chain.abortSignal = (signal: unknown) => {
    calls.push(['abortSignal', signal]);
    return Promise.resolve(response);
  };

  return chain;
}

describe('listReportRooms', () => {
  beforeEach(() => {
    calls.length = 0;
    response = { data: [room], error: null };
    vi.mocked(createPublicSupabaseClient).mockReturnValue(
      builder() as unknown as ReturnType<typeof createPublicSupabaseClient>,
    );
  });

  it('reads the active rooms of one hospital with a limit and a timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    expect(await listReportRooms(hospitalId)).toEqual([room]);
    expect(calls).toEqual([
      ['from', 'rooms'],
      ['select', 'room_id, name_bn, name_en, room_number'],
      ['eq', 'hospital_id', hospitalId],
      ['eq', 'is_active', true],
      ['order', 'room_id', { ascending: true }],
      ['limit', reportsConfig.maxRoomChoices],
      ['abortSignal', expect.any(AbortSignal)],
    ]);
    expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
  });

  it.each([
    { name: 'a database error', value: { data: null, error: { message: 'Private detail' } } },
    { name: 'missing data', value: { data: null, error: null } },
  ])('reports $name without its details', async ({ value }) => {
    response = value;

    await expect(listReportRooms(hospitalId)).rejects.toThrow('REPORT_ROOMS_UNAVAILABLE');
  });
});
