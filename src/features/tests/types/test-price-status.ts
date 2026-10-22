export type TestPriceStatus =
  | Readonly<{
      status: 'demo';
    }>
  | Readonly<{
      status: 'unknown';
    }>
  | Readonly<{
      status: 'unverified';
      amount: number;
    }>
  | Readonly<{
      status: 'verified';
      amount: number;
      source: string;
      verifiedAt: string;
    }>;
