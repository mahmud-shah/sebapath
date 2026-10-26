export type StaffMfaRecoveryResult =
  | Readonly<{
      status: 'removed';
    }>
  | Readonly<{
      status: 'error';
      kind: 'invalid-input' | 'state-changed' | 'rate-limited' | 'unavailable';
    }>;
