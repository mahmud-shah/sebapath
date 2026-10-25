export type StaffSignOutResult =
  | Readonly<{
      status: 'signed-out';
    }>
  | Readonly<{
      status: 'error';
      kind: 'unavailable';
    }>;
