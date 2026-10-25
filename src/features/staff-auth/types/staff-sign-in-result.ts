export type StaffSignInResult =
  | Readonly<{
      status: 'signed-in';
    }>
  | Readonly<{
      status: 'error';
      kind: 'invalid-input' | 'rejected' | 'rate-limited' | 'unavailable';
    }>;
