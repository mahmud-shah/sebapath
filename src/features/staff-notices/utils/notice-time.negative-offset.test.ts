import { describe, expect, it, vi } from 'vitest';

import { hospitalLocalToTimestamp, hospitalTimestampToLocal } from './notice-time';

vi.mock('@/shared/config/app', () => ({
  appConfig: { timezone: 'America/Sao_Paulo' },
}));

describe('hospital local time west of UTC', () => {
  it('writes a negative offset', () => {
    expect(hospitalLocalToTimestamp('2026-11-21T09:30')).toBe('2026-11-21T09:30:00-03:00');
  });

  it('reads a stored timestamp back as the same wall-clock time', () => {
    expect(hospitalTimestampToLocal('2026-11-21T12:30:00Z')).toBe('2026-11-21T09:30');
  });
});
