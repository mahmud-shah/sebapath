export const mapsConfig = {
  searchUrl: 'https://www.google.com/maps/search/',
  apiVersion: '1',
  minLatitude: -90,
  maxLatitude: 90,
  minLongitude: -180,
  maxLongitude: 180,
  targetTypes: ['hospital', 'building', 'entrance'],
} as const;
