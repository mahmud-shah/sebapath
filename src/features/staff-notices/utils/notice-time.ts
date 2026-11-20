import { appConfig } from '@/shared/config/app';

const fractionPattern = /\.(\d+)(?=Z|[+-]\d{2}:\d{2}$)/;

export function timestampMicroseconds(value: string): bigint | null {
  const fraction = (fractionPattern.exec(value)?.[1] ?? '').replace(/0+$/, '');

  if (fraction.length > 6) {
    return null;
  }

  const milliseconds = Date.parse(value.replace(fractionPattern, ''));

  if (!Number.isFinite(milliseconds)) {
    return null;
  }

  return BigInt(milliseconds) * 1000n + BigInt(fraction.padEnd(6, '0'));
}

export function timestampsMatch(expected: string | null, actual: string | null): boolean {
  if (expected === null || actual === null) {
    return expected === actual;
  }

  const expectedValue = timestampMicroseconds(expected);
  const actualValue = timestampMicroseconds(actual);

  return expectedValue !== null && actualValue !== null && expectedValue === actualValue;
}

function hospitalOffsetMinutes(instant: number): number {
  const offset = new Intl.DateTimeFormat('en-US', {
    timeZone: appConfig.timezone,
    timeZoneName: 'longOffset',
  })
    .formatToParts(instant)
    .find((part) => part.type === 'timeZoneName')?.value;

  const match = /^GMT(?:([+-])(\d{2}):(\d{2}))?$/.exec(offset ?? '');

  if (!match) {
    throw new Error('UNSUPPORTED_TIME_ZONE_OFFSET');
  }

  const minutes = Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);

  return match[1] === '-' ? -minutes : minutes;
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const absolute = Math.abs(minutes);

  return `${sign}${String(Math.floor(absolute / 60)).padStart(2, '0')}:${String(
    absolute % 60,
  ).padStart(2, '0')}`;
}

export function hospitalLocalToTimestamp(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const asUtc = Date.parse(`${value}:00Z`);

  if (!Number.isFinite(asUtc)) {
    return null;
  }

  const offset = hospitalOffsetMinutes(asUtc);
  const timestamp = `${value}:00${formatOffset(offset)}`;

  return hospitalTimestampToLocal(timestamp) === value ? timestamp : null;
}

export function hospitalTimestampToLocal(value: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: appConfig.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value));

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';

  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}
