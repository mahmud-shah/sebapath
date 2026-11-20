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

type WallClock = Readonly<{
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}>;

// Read only numeric date parts: browsers format time zone names differently.
function hospitalWallClock(instant: number): WallClock | null {
  if (!Number.isFinite(instant)) {
    return null;
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: appConfig.timezone,
    numberingSystem: 'latn',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(instant);

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);

  const clock = {
    year: part('year'),
    month: part('month'),
    day: part('day'),
    // Some engines write midnight as 24 even when asked for a 0–23 clock.
    hour: part('hour') % 24,
    minute: part('minute'),
  };

  return Object.values(clock).every(Number.isInteger) ? clock : null;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const absolute = Math.abs(minutes);

  return `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

export function hospitalLocalToTimestamp(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const asUtc = Date.parse(`${value}:00Z`);

  if (!Number.isFinite(asUtc)) {
    return null;
  }

  // The wall clock at the UTC reading of the value gives the zone's offset for that day.
  const clock = hospitalWallClock(asUtc);

  if (clock === null) {
    return null;
  }

  const offset =
    (Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute) - asUtc) / 60_000;
  const timestamp = `${value}:00${formatOffset(offset)}`;

  return hospitalTimestampToLocal(timestamp) === value ? timestamp : null;
}

export function hospitalTimestampToLocal(value: string): string {
  const clock = hospitalWallClock(Date.parse(value));

  if (clock === null) {
    return '';
  }

  return `${pad(clock.year, 4)}-${pad(clock.month)}-${pad(clock.day)}T${pad(clock.hour)}:${pad(
    clock.minute,
  )}`;
}
