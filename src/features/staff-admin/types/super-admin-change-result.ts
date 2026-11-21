export type SuperAdminChangeResult =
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
        | 'last-super-admin'
        | 'membership-not-found'
        | 'user-not-found'
        | 'unavailable'
        | 'outcome-unknown';
    }>;
