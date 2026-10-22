export type TestPlanAction =
  | Readonly<{
      type: 'add';
      hospitalId: string;
      testId: string;
    }>
  | Readonly<{
      type: 'remove';
      hospitalId: string;
      testId: string;
    }>
  | Readonly<{
      type: 'clear';
    }>;
