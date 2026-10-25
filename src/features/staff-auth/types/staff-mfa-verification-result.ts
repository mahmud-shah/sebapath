export type StaffMfaVerificationResult =
  | Readonly<{
      status: 'verified';
    }>
  | Readonly<{
      status: 'error';
      kind: 'invalid-input' | 'rejected' | 'rate-limited' | 'unavailable';
    }>;
