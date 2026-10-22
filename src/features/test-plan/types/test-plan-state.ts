export type TestPlanState = Readonly<{
  hospitalId: string | null;
  testIds: readonly string[];
}>;
