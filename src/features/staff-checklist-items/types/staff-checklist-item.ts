import type { z } from 'zod';

import type {
  staffChecklistItemChangeSchema,
  staffChecklistItemSchema,
} from '../utils/staff-checklist-item.schema';

export type StaffChecklistItemChange = z.infer<typeof staffChecklistItemChangeSchema>;

export type StaffChecklistItem = z.infer<typeof staffChecklistItemSchema>;
