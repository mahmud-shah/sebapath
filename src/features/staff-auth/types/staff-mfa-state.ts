export type StaffMfaState =
  | Readonly<{
      status: 'signed-out';
    }>
  | Readonly<{
      status: 'enrollment-required';
      userId: string;
    }>
  | Readonly<{
      status: 'verification-required';
      userId: string;
      factors: readonly Readonly<{
        id: string;
        friendlyName: string | null;
      }>[];
    }>
  | Readonly<{
      status: 'mfa-verified';
      userId: string;
    }>
  | Readonly<{
      status: 'unsupported-factor';
    }>
  | Readonly<{
      status: 'unavailable';
    }>;
