import { z } from 'zod';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

const revisionSchema = z.int().min(0).max(Number.MAX_SAFE_INTEGER);

const slugSchema = z
  .string()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .refine((value) => value === value.trim(), {
    message: 'The slug must not contain surrounding whitespace.',
  });

function textSchema(maxLength: number) {
  return z
    .string()
    .transform((value) => value.replace(/^ +| +$/g, ''))
    .refine(
      (value) => {
        const length = Array.from(value).length;
        return length >= 1 && length <= maxLength;
      },
      { message: `Must contain between 1 and ${maxLength} characters.` },
    );
}

const nameSchema = textSchema(240);
const descriptionSchema = textSchema(1000).nullable();

function requireDescriptionPair(
  bangla: string | null,
  english: string | null,
  context: z.RefinementCtx,
  path: string,
) {
  if ((bangla === null) !== (english === null)) {
    context.addIssue({
      code: 'custom',
      path: [path],
      message: 'Supply the description in both languages or in neither.',
    });
  }
}

export const staffChecklistItemChangeSchema = z
  .strictObject({
    hospitalId: uuidSchema,
    itemId: uuidSchema.nullable(),
    slug: slugSchema,
    nameBn: nameSchema,
    nameEn: nameSchema,
    descriptionBn: descriptionSchema,
    descriptionEn: descriptionSchema,
    isActive: z.boolean(),
    expectedRevision: revisionSchema.nullable(),
  })
  .superRefine((value, context) => {
    requireDescriptionPair(
      value.descriptionBn,
      value.descriptionEn,
      context,
      value.descriptionBn === null ? 'descriptionBn' : 'descriptionEn',
    );

    if (value.itemId === null && value.expectedRevision !== null) {
      context.addIssue({
        code: 'custom',
        path: ['expectedRevision'],
        message: 'A new item must have a null expected revision.',
      });
    }

    if (value.itemId !== null && value.expectedRevision === null) {
      context.addIssue({
        code: 'custom',
        path: ['expectedRevision'],
        message: 'An existing item requires its current revision.',
      });
    }
  });

export const staffChecklistItemSchema = z
  .strictObject({
    item_id: uuidSchema,
    hospital_id: uuidSchema,
    slug: slugSchema,
    name_bn: nameSchema,
    name_en: nameSchema,
    description_bn: descriptionSchema,
    description_en: descriptionSchema,
    is_active: z.boolean(),
    revision: revisionSchema,
  })
  .superRefine((value, context) => {
    requireDescriptionPair(value.description_bn, value.description_en, context, 'description_bn');
  });
