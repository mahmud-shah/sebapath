import type { z } from 'zod';

import type { staffTestChangeSchema, staffTestSchema } from '../utils/staff-test.schema';

export type StaffTestChange = z.infer<typeof staffTestChangeSchema>;

export type StaffTest = z.infer<typeof staffTestSchema>;
