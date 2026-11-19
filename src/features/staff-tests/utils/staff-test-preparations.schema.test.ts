import { describe, expect, it } from 'vitest';

import type {
  SavedTestPreparations,
  StaffTestPreparationsChange,
} from '../types/staff-test-preparations';
import { savedPreparationsMatchChange } from './saved-preparations-match-change';
import {
  savedTestPreparationsSchema,
  staffTestPreparationsChangeSchema,
  staffTestPreparationsQuerySchema,
  staffTestPreparationsResponseSchema,
} from './staff-test-preparations.schema';

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';
const stepId = '50000000-0000-4000-8000-000000000001';
const otherStepId = '50000000-0000-4000-8000-000000000002';

const step = {
  preparation_id: stepId,
  instruction_bn: 'রাতে খাবার খান',
  instruction_en: 'Eat dinner',
};
const otherStep = {
  preparation_id: otherStepId,
  instruction_bn: 'সকালে আসুন',
  instruction_en: 'Come in the morning',
};

const loaded = {
  user_id: userId,
  hospital_id: hospitalId,
  test_id: testId,
  preparations: [step, otherStep],
};

const change = {
  hospitalId,
  testId,
  expectedPreparations: [
    { preparationId: stepId, instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
  ],
  preparations: [
    { instructionBn: 'সকালে আসুন', instructionEn: 'Come in the morning' },
    { instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
  ],
};

function steps(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    instructionBn: `ধাপ ${index}`,
    instructionEn: `Step ${index}`,
  }));
}

function acceptsChange(input: unknown) {
  return staffTestPreparationsChangeSchema.safeParse(input).success;
}

describe('staff test preparations query', () => {
  it('normalizes both IDs', () => {
    expect(
      staffTestPreparationsQuerySchema.parse({
        hospitalId: hospitalId.toUpperCase(),
        testId: testId.toUpperCase(),
      }),
    ).toEqual({ hospitalId, testId });
  });

  it.each([{}, { hospitalId }, { hospitalId, testId: 'x' }, { hospitalId, testId, x: 1 }])(
    'rejects query %j',
    (input) => {
      expect(staffTestPreparationsQuerySchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('loaded and saved preparation steps', () => {
  it('accepts the loaded steps and keeps their order', () => {
    expect(staffTestPreparationsResponseSchema.parse(loaded)).toEqual(loaded);
  });

  it('accepts repeated instructions in different steps', () => {
    const repeated = { ...otherStep, instruction_bn: step.instruction_bn };

    expect(
      staffTestPreparationsResponseSchema.safeParse({ ...loaded, preparations: [step, repeated] })
        .success,
    ).toBe(true);
  });

  it('accepts a saved list without a caller', () => {
    const saved = { hospital_id: hospitalId, test_id: testId, preparations: [step] };

    expect(savedTestPreparationsSchema.parse(saved)).toEqual(saved);
    expect(savedTestPreparationsSchema.safeParse({ ...saved, user_id: userId }).success).toBe(
      false,
    );
  });

  it.each<{ name: string; preparations: unknown[] }>([
    { name: 'a repeated ID', preparations: [step, { ...otherStep, preparation_id: stepId }] },
    { name: 'a missing English instruction', preparations: [{ ...step, instruction_en: ' ' }] },
    { name: 'an unexpected field', preparations: [{ ...step, display_order: 1 }] },
    {
      name: 'too many steps',
      preparations: Array.from({ length: 21 }, (_, index) => ({
        ...step,
        preparation_id: `50000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      })),
    },
  ])('rejects $name', ({ preparations }) => {
    expect(staffTestPreparationsResponseSchema.safeParse({ ...loaded, preparations }).success).toBe(
      false,
    );
  });

  it.each([null, {}, { data: loaded }, { ...loaded, extra: true }])(
    'rejects malformed response %j',
    (input) => {
      expect(staffTestPreparationsResponseSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('staff test preparations change', () => {
  it('accepts a change and trims ordinary spaces from new steps', () => {
    expect(
      staffTestPreparationsChangeSchema.parse({
        ...change,
        preparations: [{ instructionBn: '  সকালে আসুন  ', instructionEn: ' Come early ' }],
      }).preparations,
    ).toEqual([{ instructionBn: 'সকালে আসুন', instructionEn: 'Come early' }]);
  });

  it('keeps the loaded steps exactly as they were', () => {
    const input = {
      ...change,
      expectedPreparations: [
        { preparationId: stepId.toUpperCase(), instructionBn: ' x ', instructionEn: 'y ' },
      ],
    };

    expect(staffTestPreparationsChangeSchema.parse(input).expectedPreparations).toEqual([
      { preparationId: stepId, instructionBn: ' x ', instructionEn: 'y ' },
    ]);
  });

  it('accepts removing every step, the maximum count and 1500 characters', () => {
    expect(acceptsChange({ ...change, preparations: [] })).toBe(true);
    expect(acceptsChange({ ...change, preparations: steps(20) })).toBe(true);
    expect(
      acceptsChange({
        ...change,
        preparations: [{ instructionBn: 'অ'.repeat(1500), instructionEn: 'x'.repeat(1500) }],
      }),
    ).toBe(true);
  });

  it('marks the empty instruction', () => {
    const result = staffTestPreparationsChangeSchema.safeParse({
      ...change,
      preparations: [{ instructionBn: 'সকালে আসুন', instructionEn: '  ' }],
    });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['preparations', 0, 'instructionEn'],
    ]);
  });

  it.each<{ name: string; input: unknown }>([
    { name: 'too many steps', input: { ...change, preparations: steps(21) } },
    {
      name: 'an instruction over 1500 characters',
      input: {
        ...change,
        preparations: [{ instructionBn: 'অ'.repeat(1501), instructionEn: 'x' }],
      },
    },
    {
      name: 'a missing translation',
      input: { ...change, preparations: [{ instructionBn: 'সকালে আসুন' }] },
    },
    { name: 'a new step with an ID', input: { ...change, preparations: [{ ...step }] } },
    {
      name: 'an invalid loaded ID',
      input: {
        ...change,
        expectedPreparations: [{ preparationId: 'x', instructionBn: 'x', instructionEn: 'x' }],
      },
    },
    { name: 'a missing loaded list', input: { ...change, expectedPreparations: undefined } },
    { name: 'an unexpected field', input: { ...change, revision: 1 } },
  ])('rejects $name', ({ input }) => {
    expect(acceptsChange(input)).toBe(false);
  });
});

describe('saved preparation steps match', () => {
  const parsedChange: StaffTestPreparationsChange = staffTestPreparationsChangeSchema.parse(change);
  const saved: SavedTestPreparations = {
    hospital_id: hospitalId,
    test_id: testId,
    preparations: [
      { ...otherStep, preparation_id: '50000000-0000-4000-8000-000000000003' },
      { ...step, preparation_id: '50000000-0000-4000-8000-000000000004' },
    ],
  };

  it('accepts the submitted steps in the submitted order', () => {
    expect(savedPreparationsMatchChange(saved, parsedChange)).toBe(true);
  });

  it.each<{ name: string; saved: SavedTestPreparations }>([
    { name: 'another hospital', saved: { ...saved, hospital_id: userId } },
    { name: 'another test', saved: { ...saved, test_id: userId } },
    { name: 'a missing step', saved: { ...saved, preparations: saved.preparations.slice(0, 1) } },
    {
      name: 'another order',
      saved: { ...saved, preparations: [...saved.preparations].reverse() },
    },
    {
      name: 'a changed Bangla instruction',
      saved: {
        ...saved,
        preparations: [
          { ...saved.preparations[0]!, instruction_bn: 'অন্য' },
          saved.preparations[1]!,
        ],
      },
    },
    {
      name: 'a changed English instruction',
      saved: {
        ...saved,
        preparations: [saved.preparations[0]!, { ...saved.preparations[1]!, instruction_en: 'x' }],
      },
    },
  ])('rejects $name', ({ saved: response }) => {
    expect(savedPreparationsMatchChange(response, parsedChange)).toBe(false);
  });
});
