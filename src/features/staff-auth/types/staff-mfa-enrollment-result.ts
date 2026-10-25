export type StaffMfaEnrollmentResult =
  | Readonly<{
      status: 'enrollment-created';
      factorId: string;
      qrCode: string;
      secret: string;
    }>
  | Readonly<{
      status: 'existing-factor';
    }>
  | Readonly<{
      status: 'unfinished-enrollment';
    }>
  | Readonly<{
      status: 'error';
      kind: 'signed-out' | 'rate-limited' | 'unavailable';
    }>;
