import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  hospitalLocalToTimestamp,
  hospitalTimestampToLocal,
  timestampMicroseconds,
  timestampsMatch,
} from './notice-time';

describe('timestampMicroseconds', () => {
  it.each([
    { value: '2026-11-21T03:00:00Z', expected: 1_795_230_000_000_000n },
    { value: '2026-11-21T03:00:00.123456+00:00', expected: 1_795_230_000_123_456n },
    { value: '2026-11-21T09:00:00.1+06:00', expected: 1_795_230_000_100_000n },
    { value: '2026-11-21T03:00:00.1234560+00:00', expected: 1_795_230_000_123_456n },
  ])('reads $value', ({ value, expected }) => {
    expect(timestampMicroseconds(value)).toBe(expected);
  });

  it.each(['2026-11-21T03:00:00.1234567+00:00', 'not a time', ''])('rejects %j', (value) => {
    expect(timestampMicroseconds(value)).toBeNull();
  });
});

describe('timestampsMatch', () => {
  it('matches the same instant written with different offsets and precision', () => {
    expect(
      timestampsMatch('2026-11-21T03:00:00.1234+00:00', '2026-11-21T09:00:00.123400+06:00'),
    ).toBe(true);
  });

  it('distinguishes a single microsecond', () => {
    expect(timestampsMatch('2026-11-21T03:00:00.000001Z', '2026-11-21T03:00:00Z')).toBe(false);
  });

  it.each([
    { expected: null, actual: null, result: true },
    { expected: null, actual: '2026-11-21T03:00:00Z', result: false },
    { expected: '2026-11-21T03:00:00Z', actual: null, result: false },
    { expected: 'invalid', actual: 'invalid', result: false },
  ])('compares $expected with $actual', ({ expected, actual, result }) => {
    expect(timestampsMatch(expected, actual)).toBe(result);
  });
});

describe('hospital local time', () => {
  it('converts a Dhaka wall-clock time to a timestamp with its offset', () => {
    expect(hospitalLocalToTimestamp('2026-11-21T09:30')).toBe('2026-11-21T09:30:00+06:00');
    expect(Date.parse(hospitalLocalToTimestamp('2026-11-21T09:30') ?? '')).toBe(
      Date.parse('2026-11-21T03:30:00Z'),
    );
  });

  it('shows a stored timestamp in Dhaka time', () => {
    expect(hospitalTimestampToLocal('2026-11-21T03:30:00.123456+00:00')).toBe('2026-11-21T09:30');
    expect(hospitalTimestampToLocal('2026-11-21T20:15:00Z')).toBe('2026-11-22T02:15');
  });

  it('round-trips midnight', () => {
    const timestamp = hospitalLocalToTimestamp('2026-12-31T00:00');

    expect(timestamp).toBe('2026-12-31T00:00:00+06:00');
    expect(hospitalTimestampToLocal(timestamp ?? '')).toBe('2026-12-31T00:00');
  });

  it.each(['', '2026-11-21', '2026-11-21 09:30', '2026-02-30T09:30', '2026-11-21T24:00', 'x'])(
    'rejects the local value %j',
    (value) => {
      expect(hospitalLocalToTimestamp(value)).toBeNull();
    },
  );
});

describe('hospital local time across browser differences', () => {
  const NativeDateTimeFormat = Intl.DateTimeFormat;

  function replaceDateTimeFormat(
    adjust: (parts: Intl.DateTimeFormatPart[]) => Intl.DateTimeFormatPart[],
  ) {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (
      locales?: string | string[],
      options?: Intl.DateTimeFormatOptions,
    ) {
      if (options?.timeZoneName !== undefined) {
        throw new RangeError('timeZoneName is not supported');
      }

      const format = new NativeDateTimeFormat(locales, options);

      return {
        format: format.format.bind(format),
        formatToParts: (date?: Date | number) => adjust(format.formatToParts(date)),
        resolvedOptions: format.resolvedOptions.bind(format),
      };
    } as unknown as typeof Intl.DateTimeFormat);
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not depend on time zone names', () => {
    replaceDateTimeFormat((parts) => parts);

    expect(hospitalLocalToTimestamp('2026-11-21T09:30')).toBe('2026-11-21T09:30:00+06:00');
    expect(hospitalTimestampToLocal('2026-11-21T03:30:00Z')).toBe('2026-11-21T09:30');
  });

  it('reads midnight written as hour 24', () => {
    replaceDateTimeFormat((parts) =>
      parts.map((part) =>
        part.type === 'hour' && Number(part.value) === 0 ? { ...part, value: '24' } : part,
      ),
    );

    expect(hospitalLocalToTimestamp('2026-12-31T00:00')).toBe('2026-12-31T00:00:00+06:00');
    expect(hospitalTimestampToLocal('2026-12-30T18:00:00Z')).toBe('2026-12-31T00:00');
  });

  it('rejects a value the browser cannot read instead of failing', () => {
    replaceDateTimeFormat((parts) => parts.filter((part) => part.type !== 'hour'));

    expect(hospitalLocalToTimestamp('2026-11-21T09:30')).toBeNull();
    expect(hospitalTimestampToLocal('2026-11-21T03:30:00Z')).toBe('');
  });
});

describe('unreadable stored times', () => {
  it('shows an empty field', () => {
    expect(hospitalTimestampToLocal('not a time')).toBe('');
  });
});
