import { describe, expect, it } from 'vitest';

import { groupPlanLocations, type PlanLocationSource } from './group-plan-locations';

const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';

const firstRoomId = '30000000-0000-4000-8000-000000000001';
const secondRoomId = '30000000-0000-4000-8000-000000000002';

function test(number: number, roomId: string | null): PlanLocationSource {
  return {
    hospital_id: hospitalId,
    test_id: `40000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
    room_id: roomId,
  };
}

describe('groupPlanLocations', () => {
  it('groups tests assigned to the same room', () => {
    const first = test(1, firstRoomId);
    const second = test(2, firstRoomId);

    expect(groupPlanLocations(hospitalId, [first, second])).toEqual({
      groups: [
        {
          roomId: firstRoomId,
          tests: [first, second],
        },
      ],
      unlocatedTests: [],
    });
  });

  it('preserves first-seen room order and selection order within each room', () => {
    const first = test(1, secondRoomId);
    const second = test(2, firstRoomId);
    const third = test(3, secondRoomId);

    expect(groupPlanLocations(hospitalId, [first, second, third])).toEqual({
      groups: [
        {
          roomId: secondRoomId,
          tests: [first, third],
        },
        {
          roomId: firstRoomId,
          tests: [second],
        },
      ],
      unlocatedTests: [],
    });
  });

  it('keeps tests with missing locations visible separately', () => {
    const first = test(1, null);
    const second = test(2, firstRoomId);
    const third = test(3, null);

    expect(groupPlanLocations(hospitalId, [first, second, third])).toEqual({
      groups: [
        {
          roomId: firstRoomId,
          tests: [second],
        },
      ],
      unlocatedTests: [first, third],
    });
  });

  it('rejects tests from another hospital', () => {
    const foreignTest = {
      ...test(1, firstRoomId),
      hospital_id: otherHospitalId,
    };

    expect(() => groupPlanLocations(hospitalId, [foreignTest])).toThrow('PLAN_HOSPITAL_MISMATCH');
  });

  it('rejects duplicate test IDs instead of assigning a test to multiple rooms', () => {
    const first = test(1, firstRoomId);
    const conflicting = {
      ...first,
      room_id: secondRoomId,
    };

    expect(() => groupPlanLocations(hospitalId, [first, conflicting])).toThrow(
      'DUPLICATE_PLAN_TEST',
    );
  });

  it('does not mutate the input array or its records', () => {
    const first = Object.freeze(test(1, secondRoomId));
    const second = Object.freeze(test(2, firstRoomId));
    const input = Object.freeze([first, second]);

    const result = groupPlanLocations(hospitalId, input);

    expect(input).toEqual([first, second]);
    expect(result.groups.map((group) => group.roomId)).toEqual([secondRoomId, firstRoomId]);
  });

  it('returns empty groups for an empty selection', () => {
    expect(groupPlanLocations(hospitalId, [])).toEqual({
      groups: [],
      unlocatedTests: [],
    });
  });
});
