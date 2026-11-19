import { z } from 'zod';

import { staffChecklistItemSchema } from './staff-checklist-item.schema';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

export const staffChecklistItemsQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
});

export const staffChecklistItemsResponseSchema = z
  .strictObject({
    user_id: uuidSchema,
    hospital_id: uuidSchema,
    items: z.array(staffChecklistItemSchema),
  })
  .superRefine((value, context) => {
    const itemIds = new Set<string>();
    const slugs = new Set<string>();

    value.items.forEach((item, index) => {
      if (item.hospital_id !== value.hospital_id) {
        context.addIssue({
          code: 'custom',
          path: ['items', index, 'hospital_id'],
          message: 'The item must belong to the requested hospital.',
        });
      }

      if (itemIds.has(item.item_id)) {
        context.addIssue({
          code: 'custom',
          path: ['items', index, 'item_id'],
          message: 'Item IDs must be unique.',
        });
      }

      if (slugs.has(item.slug)) {
        context.addIssue({
          code: 'custom',
          path: ['items', index, 'slug'],
          message: 'Item slugs must be unique within a hospital.',
        });
      }

      itemIds.add(item.item_id);
      slugs.add(item.slug);
    });
  });
