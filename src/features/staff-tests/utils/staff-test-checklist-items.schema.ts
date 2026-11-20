import { z } from 'zod';

export const testChecklistItemLimits = {
  maxLinkedItems: 50,
} as const;

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

function rejectDuplicateIds(
  ids: readonly string[],
  context: z.RefinementCtx,
  path: PropertyKey[] = [],
) {
  const seen = new Set<string>();

  ids.forEach((id, index) => {
    if (seen.has(id)) {
      context.addIssue({
        code: 'custom',
        path: [...path, index],
        message: 'Each item may appear only once.',
      });
    }

    seen.add(id);
  });
}

const itemIdListSchema = z
  .array(uuidSchema)
  .max(testChecklistItemLimits.maxLinkedItems)
  .superRefine((ids, context) => rejectDuplicateIds(ids, context));

export const staffTestChecklistItemSchema = z.strictObject({
  item_id: uuidSchema,
  slug: z.string().min(1),
  name_bn: z.string().min(1),
  name_en: z.string().min(1),
  is_active: z.boolean(),
  linked: z.boolean(),
});

export const staffTestChecklistItemsQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
  testId: uuidSchema,
});

export const staffTestChecklistItemsResponseSchema = z
  .strictObject({
    user_id: uuidSchema,
    hospital_id: uuidSchema,
    test_id: uuidSchema,
    items: z.array(staffTestChecklistItemSchema),
  })
  .superRefine((value, context) => {
    rejectDuplicateIds(
      value.items.map((item) => item.item_id),
      context,
      ['items'],
    );

    if (value.items.filter((item) => item.linked).length > testChecklistItemLimits.maxLinkedItems) {
      context.addIssue({
        code: 'custom',
        path: ['items'],
        message: `A test may link at most ${testChecklistItemLimits.maxLinkedItems} items.`,
      });
    }
  });

export const savedTestChecklistItemsSchema = z.strictObject({
  hospital_id: uuidSchema,
  test_id: uuidSchema,
  item_ids: itemIdListSchema,
});

export const staffTestChecklistItemsChangeSchema = z.strictObject({
  hospitalId: uuidSchema,
  testId: uuidSchema,
  expectedItemIds: itemIdListSchema,
  itemIds: itemIdListSchema,
});
