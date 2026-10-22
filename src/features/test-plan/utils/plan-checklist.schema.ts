import { z } from 'zod';

const checklistItemSchema = z.object({
  item_id: z.uuid(),
  name_bn: z.string().nullable(),
  name_en: z.string().nullable(),
  description_bn: z.string().nullable(),
  description_en: z.string().nullable(),
});

export const planChecklistSchema = z.object({
  test_id: z.uuid(),
  hospital_id: z.uuid(),
  name_bn: z.string().min(1),
  name_en: z.string().min(1),
  checklist_links: z.array(
    z
      .object({
        item_id: z.uuid(),
        item: checklistItemSchema.nullable(),
      })
      .refine((link) => link.item === null || link.item_id === link.item.item_id),
  ),
});

export type PlanChecklistSource = z.infer<typeof planChecklistSchema>;
