import type { z } from 'zod';

import type { staffAccessSchema } from '../utils/staff-access.schema';

export type StaffAccess = z.infer<typeof staffAccessSchema>;
