import { z } from 'zod';

import { staffDepartmentSchema } from './staff-department.schema';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

export const staffDepartmentsQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
});

export const staffDepartmentsResponseSchema = z
  .strictObject({
    user_id: uuidSchema,
    hospital_id: uuidSchema,
    departments: z.array(staffDepartmentSchema),
  })
  .superRefine((value, context) => {
    const departmentIds = new Set<string>();
    const slugs = new Set<string>();

    value.departments.forEach((department, index) => {
      if (department.hospital_id !== value.hospital_id) {
        context.addIssue({
          code: 'custom',
          path: ['departments', index, 'hospital_id'],
          message: 'The department must belong to the requested hospital.',
        });
      }

      if (departmentIds.has(department.department_id)) {
        context.addIssue({
          code: 'custom',
          path: ['departments', index, 'department_id'],
          message: 'Department IDs must be unique.',
        });
      }

      if (slugs.has(department.slug)) {
        context.addIssue({
          code: 'custom',
          path: ['departments', index, 'slug'],
          message: 'Department slugs must be unique within a hospital.',
        });
      }

      departmentIds.add(department.department_id);
      slugs.add(department.slug);
    });
  });
