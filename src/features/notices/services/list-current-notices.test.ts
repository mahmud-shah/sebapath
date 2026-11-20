import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { noticesConfig } from '@/shared/config/notices';
import { createPublicSupabaseClient } from '@/shared/lib/supabase/create-public-supabase-client';

import { listCurrentNotices } from './list-current-notices';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-public-supabase-client', () => ({
  createPublicSupabaseClient: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';

const notice = {
  notice_id: '70000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  test_id: null,
  room_id: null,
  title_bn: 'এক্স-রে বন্ধ',
  title_en: 'X-ray closed',
  message_bn: 'মেশিন মেরামত চলছে।',
  message_en: 'The machine is under repair.',
  notice_type: 'service_unavailable',
  starts_at: '2026-11-21T03:00:00+00:00',
  ends_at: null,
  updated_at: '2026-11-21T03:00:00+00:00',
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

describe('listCurrentNotices', () => {
  beforeEach(() => {
    calls.length = 0;
    response = { data: [notice], error: null };
    vi.mocked(createPublicSupabaseClient).mockReturnValue(
      builder() as unknown as ReturnType<typeof createPublicSupabaseClient>,
    );
  });

  it('reads the active notices of one hospital, newest start first, with a timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');

    expect(await listCurrentNotices(hospitalId)).toEqual([notice]);
    expect(calls).toEqual([
      ['from', 'notices'],
      [
        'select',
        'notice_id, hospital_id, test_id, room_id, title_bn, title_en, message_bn, message_en, notice_type, starts_at, ends_at, updated_at',
      ],
      ['eq', 'hospital_id', hospitalId],
      ['eq', 'is_active', true],
      ['order', 'starts_at', { ascending: false }],
      ['order', 'notice_id', { ascending: true }],
      ['limit', noticesConfig.maxPageSize],
      ['abortSignal', expect.any(AbortSignal)],
    ]);
    expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
  });

  it.each([
    { name: 'a database error', value: { data: null, error: { message: 'Private detail' } } },
    { name: 'missing data', value: { data: null, error: null } },
  ])('reports $name without its details', async ({ value }) => {
    response = value;

    await expect(listCurrentNotices(hospitalId)).rejects.toThrow('NOTICES_UNAVAILABLE');
  });
});
