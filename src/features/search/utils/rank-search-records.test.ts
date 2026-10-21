import { describe, expect, it } from 'vitest';

import { rankSearchRecords } from './rank-search-records';

import type { SearchIndexRecord } from '../types/search-index-record';

const cbc: SearchIndexRecord = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: '10000000-0000-4000-8000-000000000001',
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  slug: 'cbc',
  name_bn: 'সিবিসি — ডেমো',
  name_en: 'Complete Blood Count — Demo',
  fasting_required: null,
  cost_type: null,
  cost_amount: null,
  price_verified_at: null,
  updated_at: '2026-10-21T00:00:00.000Z',
  aliases: [{ alias: 'cbc' }],
  department: {
    name_bn: 'ডেমো প্যাথলজি বিভাগ',
    name_en: 'Demo Pathology Department',
  },
  room: null,
};

const ecg: SearchIndexRecord = {
  ...cbc,
  test_id: '40000000-0000-4000-8000-000000000002',
  department_id: '20000000-0000-4000-8000-000000000002',
  room_id: '30000000-0000-4000-8000-000000000002',
  slug: 'ecg',
  name_bn: 'ইসিজি — ডেমো',
  name_en: 'ECG — Demo',
  aliases: [{ alias: 'ecg' }, { alias: 'ইসিজি' }, { alias: 'heart er ecg' }],
  department: {
    name_bn: 'ডেমো কার্ডিওলজি বিভাগ',
    name_en: 'Demo Cardiology Department',
  },
  room: {
    name_bn: 'ডেমো ইসিজি কক্ষ',
    name_en: 'Demo ECG Room',
    building_name_bn: 'ডেমো ভবন এ',
    building_name_en: 'Demo Building A',
    floor_label_bn: 'দ্বিতীয় তলা',
    floor_label_en: 'Second floor',
    room_number: 'DEMO-201',
  },
};

describe('rankSearchRecords', () => {
  it('finds a test through English, Bangla and Banglish aliases', () => {
    for (const query of ['ecg', 'ইসিজি', 'heart er ecg']) {
      const results = rankSearchRecords([cbc, ecg], query);

      expect(results[0]?.test_id).toBe(ecg.test_id);
    }
  });

  it('finds tests through departments and Bangla room numbers', () => {
    expect(rankSearchRecords([cbc, ecg], 'pathology')[0]?.test_id).toBe(cbc.test_id);

    expect(rankSearchRecords([cbc, ecg], '২০১')[0]?.test_id).toBe(ecg.test_id);
  });

  it('preserves unknown values and excludes internal search fields', () => {
    const results = rankSearchRecords([cbc], 'cbc');

    expect(results[0]).toMatchObject({
      cost_type: null,
      cost_amount: null,
      fasting_required: null,
      room_id: null,
    });

    expect(results[0]).not.toHaveProperty('aliases');
    expect(results[0]).not.toHaveProperty('department');
    expect(results[0]).not.toHaveProperty('room');
  });

  it('uses test IDs to order equal scores consistently', () => {
    const first = { ...cbc, aliases: [{ alias: 'shared' }] };
    const second = { ...ecg, aliases: [{ alias: 'shared' }] };

    const results = rankSearchRecords([second, first], 'shared');

    expect(results.map((result) => result.test_id)).toEqual([cbc.test_id, ecg.test_id]);
  });

  it('returns no matches for unrelated input', () => {
    expect(rankSearchRecords([cbc, ecg], 'zzzzzz')).toEqual([]);
  });
});
