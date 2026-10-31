import type { z } from 'zod';

import type { staffHospitalSchema } from '../utils/staff-hospital.schema';

export type StaffHospital = z.infer<typeof staffHospitalSchema>;
