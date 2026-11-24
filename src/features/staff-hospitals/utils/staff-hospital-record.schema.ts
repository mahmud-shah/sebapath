import { z } from 'zod';

import { getHelplineHref } from '@/features/hospitals/utils/get-helpline-href';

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
  .refine((value) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value), {
    message: 'Use lowercase letters, numbers and single separating hyphens.',
  });

const helplineSchema = textSchema(40).refine(
  (value) =>
    getHelplineHref({
      helpline: value,
      helpline_verified_at: new Date(0).toISOString(),
      is_demo: false,
    }) !== null,
  { message: 'Enter a phone number patients can call.' },
);

const revisionSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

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
const mapTargetSchema = z.enum(['hospital', 'entrance']).nullable();
const timestampSchema = z.iso.datetime({ offset: true }).nullable();

function requireCompleteMap(
  data: Record<string, unknown>,
  ctx: z.RefinementCtx,
  fields: readonly string[],
) {
  const supplied = fields.filter((field) => data[field] !== null);

  if (supplied.length !== 0 && supplied.length !== fields.length) {
    for (const field of fields) {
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

export const staffHospitalRecordSchema = z
  .strictObject({
    hospital_id: uuidSchema,
    slug: slugSchema,
    name_bn: textSchema(200),
    name_en: textSchema(200),
    helpline: textSchema(40).nullable(),
    helpline_verified_at: timestampSchema,
    map_latitude: latitudeSchema,
    map_longitude: longitudeSchema,
    map_target_type: mapTargetSchema,
    map_verified_at: timestampSchema,
    is_demo: z.boolean(),
    is_active: z.boolean(),
    revision: revisionSchema,
  })
  .superRefine((data, ctx) => {
    if ((data.helpline === null) !== (data.helpline_verified_at === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['helpline_verified_at'],
        message: 'A helpline and its verification date must be supplied together.',
      });
    }

    requireCompleteMap(data, ctx, [
      'map_latitude',
      'map_longitude',
      'map_target_type',
      'map_verified_at',
    ]);
  });

export const staffHospitalRecordQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
});

export const staffHospitalRecordResponseSchema = z.strictObject({
  user_id: uuidSchema,
  hospital: staffHospitalRecordSchema,
});

export const staffHospitalChangeSchema = z
  .strictObject({
    hospitalId: uuidSchema.nullable(),
    slug: slugSchema,
    nameBn: textSchema(200),
    nameEn: textSchema(200),
    helpline: helplineSchema.nullable(),
    helplineVerified: z.boolean(),
    mapLatitude: latitudeSchema,
    mapLongitude: longitudeSchema,
    mapTargetType: mapTargetSchema,
    mapVerifiedAt: timestampSchema,
    isDemo: z.boolean(),
    isActive: z.boolean(),
    expectedRevision: revisionSchema.nullable(),
  })
  .superRefine((data, ctx) => {
    if ((data.hospitalId === null) !== (data.expectedRevision === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['expectedRevision'],
        message:
          'New hospitals require a null revision; existing hospitals require their revision.',
      });
    }

    if (data.helpline === null && data.helplineVerified) {
      ctx.addIssue({
        code: 'custom',
        path: ['helplineVerified'],
        message: 'Only a supplied helpline can be verified.',
      });
    }

    requireCompleteMap(data, ctx, [
      'mapLatitude',
      'mapLongitude',
      'mapTargetType',
      'mapVerifiedAt',
    ]);
  });
