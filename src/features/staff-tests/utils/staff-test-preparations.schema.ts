import { z } from 'zod';

export const testPreparationLimits = {
  maxSteps: 20,
  maxLength: 1500,
} as const;

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

export function trimInstruction(value: string) {
  return value.replace(/^ +| +$/g, '');
}

const instructionSchema = z
  .string()
  .transform(trimInstruction)
  .refine(
    (value) => {
      const length = Array.from(value).length;
      return length >= 1 && length <= testPreparationLimits.maxLength;
    },
    {
      message: `Must contain between 1 and ${testPreparationLimits.maxLength} Unicode characters.`,
    },
  );

export const staffTestPreparationSchema = z.strictObject({
  preparation_id: uuidSchema,
  instruction_bn: instructionSchema,
  instruction_en: instructionSchema,
});

const preparationListSchema = z
  .array(staffTestPreparationSchema)
  .max(testPreparationLimits.maxSteps)
  .superRefine((steps, context) => {
    const ids = new Set<string>();

    steps.forEach((step, index) => {
      if (ids.has(step.preparation_id)) {
        context.addIssue({
          code: 'custom',
          path: [index, 'preparation_id'],
          message: 'Preparation IDs must be unique.',
        });
      }

      ids.add(step.preparation_id);
    });
  });

export const staffTestPreparationsQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
  testId: uuidSchema,
});

export const staffTestPreparationsResponseSchema = z.strictObject({
  user_id: uuidSchema,
  hospital_id: uuidSchema,
  test_id: uuidSchema,
  preparations: preparationListSchema,
});

export const savedTestPreparationsSchema = z.strictObject({
  hospital_id: uuidSchema,
  test_id: uuidSchema,
  preparations: preparationListSchema,
});

export const staffTestPreparationsChangeSchema = z.strictObject({
  hospitalId: uuidSchema,
  testId: uuidSchema,
  expectedPreparations: z
    .array(
      z.strictObject({
        preparationId: uuidSchema,
        instructionBn: z.string().min(1),
        instructionEn: z.string().min(1),
      }),
    )
    .max(testPreparationLimits.maxSteps),
  preparations: z
    .array(
      z.strictObject({
        instructionBn: instructionSchema,
        instructionEn: instructionSchema,
      }),
    )
    .max(testPreparationLimits.maxSteps),
});
