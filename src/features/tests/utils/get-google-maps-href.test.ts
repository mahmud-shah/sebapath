import { describe, expect, it } from 'vitest';

import type { MapDestination } from '../types/map-destination';
import { getGoogleMapsHref } from './get-google-maps-href';

const destination: MapDestination = {
  map_latitude: 0,
  map_longitude: 0,
  map_target_type: 'hospital',
  map_verified_at: '2026-10-21T10:00:00+06:00',
};

const invalidDestinations: Partial<MapDestination>[] = [
  { map_latitude: null },
  { map_longitude: null },
  { map_target_type: null },
  { map_verified_at: null },
  { map_latitude: Number.NaN },
  { map_longitude: Number.POSITIVE_INFINITY },
  { map_latitude: 91 },
  { map_latitude: -91 },
  { map_longitude: 181 },
  { map_longitude: -181 },
  { map_target_type: 'room' },
  { map_verified_at: '' },
  { map_verified_at: 'invalid-date' },
  { map_verified_at: 'infinity' },
];

describe('getGoogleMapsHref', () => {
  it('builds an HTTPS Google Maps URL and preserves zero coordinates', () => {
    const href = getGoogleMapsHref(destination, false);

    expect(href).not.toBeNull();

    const url = new URL(href ?? '');

    expect(url.origin).toBe('https://www.google.com');
    expect(url.pathname).toBe('/maps/search/');
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('query')).toBe('0,0');
    expect([...url.searchParams.keys()].sort()).toEqual(['api', 'query']);
  });

  it('hides map links for demo data', () => {
    expect(getGoogleMapsHref(destination, true)).toBeNull();
  });

  it('handles a missing destination', () => {
    expect(getGoogleMapsHref(null, false)).toBeNull();
  });

  it.each(['hospital', 'building', 'entrance'])('accepts the destination type %s', (targetType) => {
    expect(
      getGoogleMapsHref(
        {
          ...destination,
          map_target_type: targetType,
        },
        false,
      ),
    ).not.toBeNull();
  });

  it.each([
    { latitude: -90, longitude: -180 },
    { latitude: 90, longitude: 180 },
  ])('accepts coordinate boundaries: %j', ({ latitude, longitude }) => {
    expect(
      getGoogleMapsHref(
        {
          ...destination,
          map_latitude: latitude,
          map_longitude: longitude,
        },
        false,
      ),
    ).not.toBeNull();
  });

  it.each(invalidDestinations)('hides an invalid destination: %j', (changes) => {
    expect(
      getGoogleMapsHref(
        {
          ...destination,
          ...changes,
        },
        false,
      ),
    ).toBeNull();
  });
});
