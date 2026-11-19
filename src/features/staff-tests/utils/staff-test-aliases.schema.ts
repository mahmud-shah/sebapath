import { z } from 'zod';

export const testAliasLimits = {
  maxAliases: 20,
  maxLength: 240,
} as const;

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());
const languageSchema = z.enum(['bn', 'en', 'banglish']);

function trimSpaces(value: string) {
  return value.replace(/^ +| +$/g, '');
}

export function testAliasKey(alias: string) {
  return trimSpaces(alias).toLowerCase();
}

const aliasTextSchema = z
  .string()
  .transform(trimSpaces)
  .refine(
    (value) => {
      const length = Array.from(value).length;
      return length >= 1 && length <= testAliasLimits.maxLength;
    },
    { message: `Must contain between 1 and ${testAliasLimits.maxLength} Unicode characters.` },
  );

function rejectDuplicates<T extends { alias: string }>(
  aliases: readonly T[],
  context: z.RefinementCtx,
  path: PropertyKey[],
) {
  const keys = new Set<string>();

  aliases.forEach((item, index) => {
    const key = testAliasKey(item.alias);

    if (keys.has(key)) {
      context.addIssue({
        code: 'custom',
        path: [...path, index, 'alias'],
        message: 'Each alias may appear only once.',
      });
    }

    keys.add(key);
  });
}

export const staffTestAliasSchema = z.strictObject({
  alias_id: uuidSchema,
  alias: aliasTextSchema,
  language: languageSchema,
});

const aliasListSchema = z
  .array(staffTestAliasSchema)
  .max(testAliasLimits.maxAliases)
  .superRefine((aliases, context) => {
    const ids = new Set<string>();

    aliases.forEach((item, index) => {
      if (ids.has(item.alias_id)) {
        context.addIssue({
          code: 'custom',
          path: [index, 'alias_id'],
          message: 'Alias IDs must be unique.',
        });
      }

      ids.add(item.alias_id);
    });

    rejectDuplicates(aliases, context, []);
  });

export const staffTestAliasesQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
  testId: uuidSchema,
});

export const staffTestAliasesResponseSchema = z.strictObject({
  user_id: uuidSchema,
  hospital_id: uuidSchema,
  test_id: uuidSchema,
  aliases: aliasListSchema,
});

export const savedTestAliasesSchema = z.strictObject({
  hospital_id: uuidSchema,
  test_id: uuidSchema,
  aliases: aliasListSchema,
});

export const staffTestAliasesChangeSchema = z
  .strictObject({
    hospitalId: uuidSchema,
    testId: uuidSchema,
    expectedAliases: z
      .array(
        z.strictObject({
          aliasId: uuidSchema,
          alias: z.string().min(1),
          language: languageSchema,
        }),
      )
      .max(testAliasLimits.maxAliases),
    aliases: z
      .array(
        z.strictObject({
          alias: aliasTextSchema,
          language: languageSchema,
        }),
      )
      .max(testAliasLimits.maxAliases),
  })
  .superRefine((value, context) => {
    rejectDuplicates(value.aliases, context, ['aliases']);
  });
