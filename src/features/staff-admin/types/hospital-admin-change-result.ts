export type HospitalAdminChangeResult =
  | Readonly<{
      status: 'saved';
      revision: number;
    }>
  | Readonly<{
      status:
        | 'invalid'
        | 'signed-out'
        | 'mfa-required'
        | 'account-unavailable'
        | 'forbidden'
        | 'conflict'
        | 'hospital-not-found'
        | 'membership-not-found'
        | 'user-not-eligible'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
