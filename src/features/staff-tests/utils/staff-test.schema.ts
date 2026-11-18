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
  .max(120)
  .refine((value) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value), {
    message: 'Use lowercase letters, numbers and single separating hyphens.',
  });

const revisionSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const requirementSchema = z.boolean().nullable();
const costTypeSchema = z.enum(['free', 'subsidized', 'paid']).nullable();

const costAmountSchema = z
  .number()
  .min(0)
  .max(99_999_999.99)
  .refine((value) => Math.round(value * 100) / 100 === value, {
    message: 'Use at most two decimal places.',
  })
  .nullable();

type Fields = Record<string, unknown>;

function validatePairs(
  data: Fields,
  ctx: z.RefinementCtx,
  pairs: ReadonlyArray<readonly [string, string]>,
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
}

function validatePrice(
  costType: unknown,
  costAmount: unknown,
  ctx: z.RefinementCtx,
  amountPath: string,
) {
  const consistent =
    costType === null
      ? costAmount === null
      : costType === 'free'
        ? costAmount === 0
        : costAmount === null || (typeof costAmount === 'number' && costAmount > 0);

  if (!consistent) {
    ctx.addIssue({
      code: 'custom',
      path: [amountPath],
      message: 'The amount does not match the cost type.',
    });
  }
}

const textPairs = {
  change: [
    ['operatingHoursBn', 'operatingHoursEn'],
    ['sampleCollectionHoursBn', 'sampleCollectionHoursEn'],
    ['reportDeliveryBn', 'reportDeliveryEn'],
  ],
  saved: [
    ['operating_hours_bn', 'operating_hours_en'],
    ['sample_collection_hours_bn', 'sample_collection_hours_en'],
    ['report_delivery_bn', 'report_delivery_en'],
  ],
} as const;

export const staffTestChangeSchema = z
  .strictObject({
    hospitalId: uuidSchema,
    testId: uuidSchema.nullable(),
    departmentId: uuidSchema,
    roomId: uuidSchema.nullable(),
    paymentRoomId: uuidSchema.nullable(),
    slug: slugSchema,
    nameBn: textSchema(240),
    nameEn: textSchema(240),
    explanationBn: textSchema(3000),
    explanationEn: textSchema(3000),
    operatingHoursBn: textSchema(500).nullable(),
    operatingHoursEn: textSchema(500).nullable(),
    sampleCollectionHoursBn: textSchema(500).nullable(),
    sampleCollectionHoursEn: textSchema(500).nullable(),
    reportDeliveryBn: textSchema(1000).nullable(),
    reportDeliveryEn: textSchema(1000).nullable(),
    fastingRequired: requirementSchema,
    tokenRequired: requirementSchema,
    appointmentRequired: requirementSchema,
    costType: costTypeSchema,
    costAmount: costAmountSchema,
    priceSource: textSchema(1000).nullable(),
    priceVerified: z.boolean(),
    isActive: z.boolean(),
    expectedRevision: revisionSchema.nullable(),
  })
  .superRefine((data, ctx) => {
    if ((data.testId === null) !== (data.expectedRevision === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['expectedRevision'],
        message: 'New tests require a null revision; existing tests require their revision.',
      });
    }

    validatePairs(data, ctx, textPairs.change);
    validatePrice(data.costType, data.costAmount, ctx, 'costAmount');

    if (data.priceVerified && (data.costAmount === null || data.priceSource === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['priceVerified'],
        message: 'A verified price requires an amount and a source.',
      });
    }
  });

export const staffTestSchema = z
  .strictObject({
    test_id: uuidSchema,
    hospital_id: uuidSchema,
    department_id: uuidSchema,
    room_id: uuidSchema.nullable(),
    payment_room_id: uuidSchema.nullable(),
    slug: slugSchema,
    name_bn: textSchema(240),
    name_en: textSchema(240),
    explanation_bn: textSchema(3000),
    explanation_en: textSchema(3000),
    operating_hours_bn: textSchema(500).nullable(),
    operating_hours_en: textSchema(500).nullable(),
    sample_collection_hours_bn: textSchema(500).nullable(),
    sample_collection_hours_en: textSchema(500).nullable(),
    report_delivery_bn: textSchema(1000).nullable(),
    report_delivery_en: textSchema(1000).nullable(),
    fasting_required: requirementSchema,
    token_required: requirementSchema,
    appointment_required: requirementSchema,
    cost_type: costTypeSchema,
    cost_amount: costAmountSchema,
    price_source: textSchema(1000).nullable(),
    price_verified_at: z.iso.datetime({ offset: true }).nullable(),
    is_active: z.boolean(),
    revision: revisionSchema,
  })
  .superRefine((data, ctx) => {
    validatePairs(data, ctx, textPairs.saved);
    validatePrice(data.cost_type, data.cost_amount, ctx, 'cost_amount');

    if (
      data.price_verified_at !== null &&
      (data.cost_amount === null || data.price_source === null)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['price_verified_at'],
        message: 'A verified price requires an amount and a source.',
      });
    }
  });
