export type StaffMfaFactor = Readonly<{
  id: string;
  friendlyName: string | null;
}>;

export type StaffMfaState =
  | Readonly<{
      status: 'signed-out';
    }>
  | Readonly<{
      status: 'enrollment-required';
      userId: string;
    }>
  | Readonly<{
      status: 'unfinished-enrollment';
      userId: string;
      factors: readonly StaffMfaFactor[];
    }>
  | Readonly<{
      status: 'verification-required';
      userId: string;
      factors: readonly StaffMfaFactor[];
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
