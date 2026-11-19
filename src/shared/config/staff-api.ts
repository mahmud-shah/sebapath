export const staffApiConfig = {
  accessPath: '/api/staff/access',
  hospitalsPath: '/api/staff/hospitals',
  hospitalAdminPath: '/api/staff/hospital-admins',
  requestTimeoutMs: 15_000,
  mutationMaxBodyBytes: 2_048,
  departmentsPath: '/api/staff/departments',
  roomsPath: '/api/staff/rooms',
  roomMutationMaxBodyBytes: 98_304,
  testsPath: '/api/staff/tests',
  testMutationMaxBodyBytes: 163_840,
  testAliasesPath: '/api/staff/test-aliases',
  testAliasMutationMaxBodyBytes: 131_072,
} as const;
