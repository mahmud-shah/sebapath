import { mapsConfig } from '@/shared/config/maps';

import type { MapDestination } from '../types/map-destination';

export function getGoogleMapsHref(
  destination: MapDestination | null,
  isDemo: boolean,
): string | null {
  if (isDemo || destination === null) {
    return null;
  }

  const {
    map_latitude: latitude,
    map_longitude: longitude,
    map_target_type: targetType,
    map_verified_at: verifiedAt,
  } = destination;

  if (
    latitude === null ||
    longitude === null ||
    targetType === null ||
    verifiedAt === null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < mapsConfig.minLatitude ||
    latitude > mapsConfig.maxLatitude ||
    longitude < mapsConfig.minLongitude ||
    longitude > mapsConfig.maxLongitude ||
    !mapsConfig.targetTypes.some((allowedType) => allowedType === targetType) ||
    !Number.isFinite(Date.parse(verifiedAt))
  ) {
    return null;
  }

  const url = new URL(mapsConfig.searchUrl);

  url.searchParams.set('api', mapsConfig.apiVersion);
  url.searchParams.set('query', `${latitude},${longitude}`);

  return url.toString();
}
