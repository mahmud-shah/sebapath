import type { z } from 'zod';

import type { hospitalAdminChangeSchema } from '../utils/hospital-admin-change.schema';

export type HospitalAdminChange = z.infer<typeof hospitalAdminChangeSchema>;
