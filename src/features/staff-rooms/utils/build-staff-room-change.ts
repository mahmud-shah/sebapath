import type { StaffRoom } from '../types/staff-room';

export type StaffRoomFormValues = Readonly<{
  slug: string;
  nameBn: string;
  nameEn: string;
  departmentId: string;
  buildingNameBn: string;
  buildingNameEn: string;
  floorNumber: string;
  floorLabelBn: string;
  floorLabelEn: string;
  roomNumber: string;
  landmarkBn: string;
  landmarkEn: string;
  directionsBn: string;
  directionsEn: string;
  isActive: boolean;
  mapLatitude: string;
  mapLongitude: string;
  mapTargetType: '' | 'building' | 'entrance';
  mapConfirmed: boolean;
}>;

const banglaDigits = '০১২৩৪৫৬৭৮৯';

export function toAsciiDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) => String(banglaDigits.indexOf(digit)));
}

function optionalText(value: string): string | null {
  return value.trim() === '' ? null : value;
}

function parseInteger(value: string): number {
  const normalized = toAsciiDigits(value.trim());
  return /^-?\d+$/.test(normalized) ? Number(normalized) : Number.NaN;
}

export function parseCoordinate(value: string): number | null {
  const normalized = toAsciiDigits(value.trim());

  if (normalized === '') {
    return null;
  }

  return /^-?\d{1,3}(\.\d{1,6})?$/.test(normalized) ? Number(normalized) : Number.NaN;
}

export function getStaffRoomFormValues(room: StaffRoom | null): StaffRoomFormValues {
  return {
    slug: room?.slug ?? '',
    nameBn: room?.name_bn ?? '',
    nameEn: room?.name_en ?? '',
    departmentId: room?.department_id ?? '',
    buildingNameBn: room?.building_name_bn ?? '',
    buildingNameEn: room?.building_name_en ?? '',
    floorNumber: room === null ? '' : String(room.floor_number),
    floorLabelBn: room?.floor_label_bn ?? '',
    floorLabelEn: room?.floor_label_en ?? '',
    roomNumber: room?.room_number ?? '',
    landmarkBn: room?.landmark_bn ?? '',
    landmarkEn: room?.landmark_en ?? '',
    directionsBn: room?.directions_bn ?? '',
    directionsEn: room?.directions_en ?? '',
    isActive: room?.is_active ?? true,
    mapLatitude: room === null || room.map_latitude === null ? '' : String(room.map_latitude),
    mapLongitude: room === null || room.map_longitude === null ? '' : String(room.map_longitude),
    mapTargetType: room?.map_target_type ?? '',
    mapConfirmed: false,
  };
}

export function buildStaffRoomChange(
  hospitalId: string,
  room: StaffRoom | null,
  values: StaffRoomFormValues,
  now: () => string = () => new Date().toISOString(),
) {
  const mapLatitude = parseCoordinate(values.mapLatitude);
  const mapLongitude = parseCoordinate(values.mapLongitude);
  const mapTargetType = values.mapTargetType === '' ? null : values.mapTargetType;
  const mapEmpty = mapLatitude === null && mapLongitude === null && mapTargetType === null;

  const mapUnchanged =
    room !== null &&
    room.map_verified_at !== null &&
    mapLatitude === room.map_latitude &&
    mapLongitude === room.map_longitude &&
    mapTargetType === room.map_target_type;

  const mapVerifiedAt = mapEmpty
    ? null
    : mapUnchanged
      ? room.map_verified_at
      : values.mapConfirmed
        ? now()
        : null;

  return {
    hospitalId,
    roomId: room?.room_id ?? null,
    departmentId: values.departmentId === '' ? null : values.departmentId,
    slug: values.slug,
    nameBn: values.nameBn,
    nameEn: values.nameEn,
    buildingNameBn: values.buildingNameBn,
    buildingNameEn: values.buildingNameEn,
    floorNumber: parseInteger(values.floorNumber),
    floorLabelBn: values.floorLabelBn,
    floorLabelEn: values.floorLabelEn,
    roomNumber: values.roomNumber,
    landmarkBn: optionalText(values.landmarkBn),
    landmarkEn: optionalText(values.landmarkEn),
    directionsBn: optionalText(values.directionsBn),
    directionsEn: optionalText(values.directionsEn),
    isActive: values.isActive,
    mapLatitude,
    mapLongitude,
    mapTargetType,
    mapVerifiedAt,
    expectedRevision: room?.revision ?? null,
  };
}
