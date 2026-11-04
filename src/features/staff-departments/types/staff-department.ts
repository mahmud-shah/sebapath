import type { z } from 'zod';

import type {
  staffDepartmentChangeSchema,
  staffDepartmentSchema,
} from '../utils/staff-department.schema';

export type StaffDepartmentChange = z.infer<typeof staffDepartmentChangeSchema>;

export type StaffDepartment = z.infer<typeof staffDepartmentSchema>;
