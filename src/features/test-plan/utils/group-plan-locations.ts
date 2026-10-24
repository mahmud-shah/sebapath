export type PlanLocationSource = Readonly<{
  hospital_id: string;
  test_id: string;
  room_id: string | null;
}>;

export type PlanLocationGroup<T extends PlanLocationSource> = Readonly<{
  roomId: string;
  tests: readonly T[];
}>;

export type GroupedPlanLocations<T extends PlanLocationSource> = Readonly<{
  groups: readonly PlanLocationGroup<T>[];
  unlocatedTests: readonly T[];
}>;

export function groupPlanLocations<T extends PlanLocationSource>(
  hospitalId: string,
  tests: readonly T[],
): GroupedPlanLocations<T> {
  const groups = new Map<string, T[]>();
  const unlocatedTests: T[] = [];
  const seenTestIds = new Set<string>();

  for (const test of tests) {
    if (test.hospital_id !== hospitalId) {
      throw new Error('PLAN_HOSPITAL_MISMATCH');
    }

    if (seenTestIds.has(test.test_id)) {
      throw new Error('DUPLICATE_PLAN_TEST');
    }

    seenTestIds.add(test.test_id);

    if (test.room_id === null) {
      unlocatedTests.push(test);
      continue;
    }

    const existing = groups.get(test.room_id);

    if (existing) {
      existing.push(test);
    } else {
      groups.set(test.room_id, [test]);
    }
  }

  return {
    groups: Array.from(groups, ([roomId, groupedTests]) => ({
      roomId,
      tests: groupedTests,
    })),
    unlocatedTests,
  };
}
