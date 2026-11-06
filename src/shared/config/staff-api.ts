export const staffApiConfig = {
  accessPath: '/api/staff/access',
  hospitalsPath: '/api/staff/hospitals',
  hospitalAdminPath: '/api/staff/hospital-admins',
  requestTimeoutMs: 15_000,
  mutationMaxBodyBytes: 2_048,
  departmentsPath: '/api/staff/departments',
} as const;
