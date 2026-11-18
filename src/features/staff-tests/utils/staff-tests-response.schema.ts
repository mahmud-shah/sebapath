import { z } from 'zod';

import { staffTestSchema } from './staff-test.schema';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

export const staffTestsQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
});

export const staffTestsResponseSchema = z
  .strictObject({
    user_id: uuidSchema,
    hospital_id: uuidSchema,
    tests: z.array(staffTestSchema),
  })
  .superRefine((value, context) => {
    const testIds = new Set<string>();
    const slugs = new Set<string>();

    value.tests.forEach((test, index) => {
      if (test.hospital_id !== value.hospital_id) {
        context.addIssue({
          code: 'custom',
          path: ['tests', index, 'hospital_id'],
          message: 'The test must belong to the requested hospital.',
        });
      }

      if (testIds.has(test.test_id)) {
        context.addIssue({
          code: 'custom',
          path: ['tests', index, 'test_id'],
          message: 'Test IDs must be unique.',
        });
      }

      if (slugs.has(test.slug)) {
        context.addIssue({
          code: 'custom',
          path: ['tests', index, 'slug'],
          message: 'Test slugs must be unique within a hospital.',
        });
      }

      testIds.add(test.test_id);
      slugs.add(test.slug);
    });
  });
