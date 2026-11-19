import { describe, expect, it } from 'vitest';

import {
  savedTestAliasesSchema,
  staffTestAliasesChangeSchema,
  staffTestAliasesQuerySchema,
  staffTestAliasesResponseSchema,
  testAliasKey,
} from './staff-test-aliases.schema';

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const testId = '40000000-0000-4000-8000-000000000001';
const aliasId = '50000000-0000-4000-8000-000000000001';
const otherAliasId = '50000000-0000-4000-8000-000000000002';

const alias = { alias_id: aliasId, alias: 'সিবিসি', language: 'bn' };
const otherAlias = { alias_id: otherAliasId, alias: 'cbc', language: 'en' };

const loaded = {
  user_id: userId,
  hospital_id: hospitalId,
  test_id: testId,
  aliases: [alias, otherAlias],
};

const change = {
  hospitalId,
  testId,
  expectedAliases: [{ aliasId, alias: 'সিবিসি', language: 'bn' }],
  aliases: [
    { alias: 'সিবিসি', language: 'bn' },
    { alias: 'rokter cbc', language: 'banglish' },
  ],
};

function aliases(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    alias: `alias ${index}`,
    language: 'en',
  }));
}

function acceptsChange(input: unknown) {
  return staffTestAliasesChangeSchema.safeParse(input).success;
}

describe('test alias key', () => {
  it('ignores surrounding spaces and letter case', () => {
    expect(testAliasKey('  CBC  ')).toBe('cbc');
  });
});

describe('staff test aliases query', () => {
  it('normalizes both IDs', () => {
    expect(
      staffTestAliasesQuerySchema.parse({
        hospitalId: hospitalId.toUpperCase(),
        testId: testId.toUpperCase(),
      }),
    ).toEqual({ hospitalId, testId });
  });

  it.each([{}, { hospitalId }, { hospitalId, testId: 'invalid' }, { hospitalId, testId, x: 1 }])(
    'rejects query %j',
    (input) => {
      expect(staffTestAliasesQuerySchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('loaded and saved aliases', () => {
  it('accepts the loaded aliases and keeps their order', () => {
    expect(staffTestAliasesResponseSchema.parse(loaded)).toEqual(loaded);
  });

  it('accepts an empty list', () => {
    expect(staffTestAliasesResponseSchema.parse({ ...loaded, aliases: [] }).aliases).toEqual([]);
  });

  it('accepts a saved list without a caller', () => {
    const saved = { hospital_id: hospitalId, test_id: testId, aliases: [alias] };

    expect(savedTestAliasesSchema.parse(saved)).toEqual(saved);
    expect(savedTestAliasesSchema.safeParse({ ...saved, user_id: userId }).success).toBe(false);
  });

  it.each<{ name: string; aliases: unknown[] }>([
    { name: 'a duplicate alias ID', aliases: [alias, { ...otherAlias, alias_id: aliasId }] },
    { name: 'a duplicate name', aliases: [alias, { ...otherAlias, alias: ' সিবিসি ' }] },
    { name: 'an unknown language', aliases: [{ ...alias, language: 'hindi' }] },
    { name: 'a blank name', aliases: [{ ...alias, alias: '   ' }] },
    { name: 'an unexpected field', aliases: [{ ...alias, revision: 1 }] },
    {
      name: 'too many aliases',
      aliases: Array.from({ length: 21 }, (_, index) => ({
        alias_id: `50000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        alias: `alias ${index}`,
        language: 'en',
      })),
    },
  ])('rejects $name', ({ aliases: list }) => {
    expect(staffTestAliasesResponseSchema.safeParse({ ...loaded, aliases: list }).success).toBe(
      false,
    );
  });

  it.each([null, {}, { data: loaded }, { ...loaded, extra: true }, { ...loaded, user_id: 'x' }])(
    'rejects malformed response %j',
    (input) => {
      expect(staffTestAliasesResponseSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('staff test aliases change', () => {
  it('accepts a change and trims ordinary spaces from new names', () => {
    expect(
      staffTestAliasesChangeSchema.parse({
        ...change,
        aliases: [{ alias: '  rokter cbc  ', language: 'banglish' }],
      }).aliases,
    ).toEqual([{ alias: 'rokter cbc', language: 'banglish' }]);
  });

  it('keeps the loaded names exactly as they were', () => {
    const input = {
      ...change,
      expectedAliases: [{ aliasId: aliasId.toUpperCase(), alias: ' cbc ', language: 'en' }],
    };

    expect(staffTestAliasesChangeSchema.parse(input).expectedAliases).toEqual([
      { aliasId, alias: ' cbc ', language: 'en' },
    ]);
  });

  it('accepts removing every alias and the maximum count', () => {
    expect(acceptsChange({ ...change, aliases: [] })).toBe(true);
    expect(acceptsChange({ ...change, aliases: aliases(20) })).toBe(true);
  });

  it('accepts 240 Bangla characters', () => {
    expect(
      acceptsChange({ ...change, aliases: [{ alias: 'অ'.repeat(240), language: 'bn' }] }),
    ).toBe(true);
  });

  it('marks a repeated name on the later entry', () => {
    const result = staffTestAliasesChangeSchema.safeParse({
      ...change,
      aliases: [
        { alias: 'CBC', language: 'en' },
        { alias: ' cbc ', language: 'banglish' },
      ],
    });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['aliases', 1, 'alias']]);
  });

  it.each<{ name: string; input: unknown }>([
    { name: 'too many aliases', input: { ...change, aliases: aliases(21) } },
    { name: 'a blank name', input: { ...change, aliases: [{ alias: ' ', language: 'en' }] } },
    {
      name: 'a name over 240 characters',
      input: { ...change, aliases: [{ alias: 'অ'.repeat(241), language: 'bn' }] },
    },
    {
      name: 'an unknown language',
      input: { ...change, aliases: [{ alias: 'x', language: 'hi' }] },
    },
    { name: 'a new alias with an ID', input: { ...change, aliases: [{ ...alias }] } },
    {
      name: 'an invalid loaded ID',
      input: { ...change, expectedAliases: [{ aliasId: 'x', alias: 'x', language: 'en' }] },
    },
    {
      name: 'an empty loaded name',
      input: { ...change, expectedAliases: [{ aliasId, alias: '', language: 'en' }] },
    },
    { name: 'a missing loaded list', input: { ...change, expectedAliases: undefined } },
    { name: 'an invalid test ID', input: { ...change, testId: 'x' } },
    { name: 'an unexpected field', input: { ...change, revision: 1 } },
  ])('rejects $name', ({ input }) => {
    expect(acceptsChange(input)).toBe(false);
  });
});
