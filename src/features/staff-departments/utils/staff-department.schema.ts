import { z } from 'zod';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

const revisionSchema = z.int().min(0).max(Number.MAX_SAFE_INTEGER);

const slugSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .refine((value) => value === value.trim(), {
    message: 'The slug must not contain surrounding whitespace.',
  });

// PostgreSQL btrim(text) removes ordinary spaces by default.
const nameSchema = z
  .string()
  .transform((value) => value.replace(/^ +| +$/g, ''))
  .refine(
    (value) => {
      const length = Array.from(value).length;
      return length >= 1 && length <= 160;
    },
    {
      message: 'The name must contain between 1 and 160 characters.',
    },
  );

export const staffDepartmentChangeSchema = z
  .strictObject({
    hospitalId: uuidSchema,
    departmentId: uuidSchema.nullable(),
    slug: slugSchema,
    nameBn: nameSchema,
    nameEn: nameSchema,
    isActive: z.boolean(),
    expectedRevision: revisionSchema.nullable(),
  })
  .superRefine((value, context) => {
    if (value.departmentId === null && value.expectedRevision !== null) {
      context.addIssue({
        code: 'custom',
        path: ['expectedRevision'],
        message: 'A new department must have a null expected revision.',
      });
    }

    if (value.departmentId !== null && value.expectedRevision === null) {
      context.addIssue({
        code: 'custom',
        path: ['expectedRevision'],
        message: 'An existing department requires its current revision.',
      });
    }
  });

export const staffDepartmentSchema = z.strictObject({
  department_id: uuidSchema,
  hospital_id: uuidSchema,
  slug: slugSchema,
  name_bn: nameSchema,
  name_en: nameSchema,
  is_active: z.boolean(),
  revision: revisionSchema,
});
