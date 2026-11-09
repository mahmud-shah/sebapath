import { z } from 'zod';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

function textSchema(maxLength: number) {
  return z
    .string()
    .transform((value) => value.replace(/^ +| +$/g, ''))
    .refine(
      (value) => {
        const length = Array.from(value).length;
        return length >= 1 && length <= maxLength;
      },
      { message: `Must contain between 1 and ${maxLength} Unicode characters.` },
    );
}

const slugSchema = z
  .string()
  .min(2)
  .max(80)
  .refine((value) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && !/[^a-z0-9-]/.test(value), {
    message: 'Use lowercase letters, numbers and single separating hyphens.',
  });

const revisionSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const floorNumberSchema = z.number().int().min(-32768).max(32767);

function coordinateSchema(minimum: number, maximum: number) {
  return z
    .number()
    .min(minimum)
    .max(maximum)
    .refine((value) => Number(value.toFixed(6)) === value, {
      message: 'Use at most six decimal places.',
    })
    .nullable();
}

const latitudeSchema = coordinateSchema(-90, 90);
const longitudeSchema = coordinateSchema(-180, 180);
const mapTargetSchema = z.enum(['building', 'entrance']).nullable();
const mapVerifiedAtSchema = z.iso.datetime({ offset: true }).nullable();

function validateGroups(
  data: Record<string, unknown>,
  ctx: z.RefinementCtx,
  pairs: ReadonlyArray<readonly [string, string]>,
  mapFields: readonly string[],
) {
  for (const [first, second] of pairs) {
    if ((data[first] === null) !== (data[second] === null)) {
      ctx.addIssue({
        code: 'custom',
        path: [data[first] === null ? first : second],
        message: 'Supply both translations or set both to null.',
      });
    }
  }

  const suppliedMapFields = mapFields.filter((field) => data[field] !== null);

  if (suppliedMapFields.length !== 0 && suppliedMapFields.length !== mapFields.length) {
    for (const field of mapFields) {
      if (data[field] === null) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: 'Supply all map fields or set all of them to null.',
        });
      }
    }
  }
}

export const staffRoomChangeSchema = z
  .strictObject({
    hospitalId: uuidSchema,
    roomId: uuidSchema.nullable(),
    departmentId: uuidSchema.nullable(),
    slug: slugSchema,
    nameBn: textSchema(160),
    nameEn: textSchema(160),
    buildingNameBn: textSchema(160),
    buildingNameEn: textSchema(160),
    floorNumber: floorNumberSchema,
    floorLabelBn: textSchema(80),
    floorLabelEn: textSchema(80),
    roomNumber: textSchema(40),
    landmarkBn: textSchema(500).nullable(),
    landmarkEn: textSchema(500).nullable(),
    directionsBn: textSchema(2000).nullable(),
    directionsEn: textSchema(2000).nullable(),
    isActive: z.boolean(),
    mapLatitude: latitudeSchema,
    mapLongitude: longitudeSchema,
    mapTargetType: mapTargetSchema,
    mapVerifiedAt: mapVerifiedAtSchema,
    expectedRevision: revisionSchema.nullable(),
  })
  .superRefine((data, ctx) => {
    if ((data.roomId === null) !== (data.expectedRevision === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['expectedRevision'],
        message: 'New rooms require a null revision; existing rooms require their revision.',
      });
    }

    validateGroups(
      data,
      ctx,
      [
        ['landmarkBn', 'landmarkEn'],
        ['directionsBn', 'directionsEn'],
      ],
      ['mapLatitude', 'mapLongitude', 'mapTargetType', 'mapVerifiedAt'],
    );
  });

export const staffRoomSchema = z
  .strictObject({
    room_id: uuidSchema,
    hospital_id: uuidSchema,
    department_id: uuidSchema.nullable(),
    slug: slugSchema,
    name_bn: textSchema(160),
    name_en: textSchema(160),
    building_name_bn: textSchema(160),
    building_name_en: textSchema(160),
    floor_number: floorNumberSchema,
    floor_label_bn: textSchema(80),
    floor_label_en: textSchema(80),
    room_number: textSchema(40),
    landmark_bn: textSchema(500).nullable(),
    landmark_en: textSchema(500).nullable(),
    directions_bn: textSchema(2000).nullable(),
    directions_en: textSchema(2000).nullable(),
    is_active: z.boolean(),
    map_latitude: latitudeSchema,
    map_longitude: longitudeSchema,
    map_target_type: mapTargetSchema,
    map_verified_at: mapVerifiedAtSchema,
    revision: revisionSchema,
  })
  .superRefine((data, ctx) => {
    validateGroups(
      data,
      ctx,
      [
        ['landmark_bn', 'landmark_en'],
        ['directions_bn', 'directions_en'],
      ],
      ['map_latitude', 'map_longitude', 'map_target_type', 'map_verified_at'],
    );
  });
