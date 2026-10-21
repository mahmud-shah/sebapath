import { describe, expect, it } from 'vitest';

import { supabaseEnvironmentSchema } from './supabase-environment.schema';

const validEnvironment = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://sebapath-fixture.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_fixture',
};

describe('Supabase environment validation', () => {
  it('accepts a project URL and publishable key', () => {
    const result = supabaseEnvironmentSchema.safeParse(validEnvironment);

    expect(result.success).toBe(true);
  });

  it('removes surrounding whitespace', () => {
    const result = supabaseEnvironmentSchema.parse({
      NEXT_PUBLIC_SUPABASE_URL: ` ${validEnvironment.NEXT_PUBLIC_SUPABASE_URL} `,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: ` ${validEnvironment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY} `,
    });

    expect(result).toEqual(validEnvironment);
  });

  it.each([
    ['missing URL', undefined],
    ['empty URL', ''],
    ['malformed URL', 'not-a-url'],
    ['unencrypted URL', 'http://sebapath-fixture.supabase.co'],
  ])('rejects a %s', (_label, url) => {
    const result = supabaseEnvironmentSchema.safeParse({
      ...validEnvironment,
      NEXT_PUBLIC_SUPABASE_URL: url,
    });

    expect(result.success).toBe(false);
  });

  it.each([
    ['missing key', undefined],
    ['empty key', ''],
    ['secret key', 'sb_secret_test_fixture'],
    ['incomplete publishable key', 'sb_publishable_'],
    ['key containing whitespace', 'sb_publishable_test fixture'],
  ])('rejects a %s', (_label, key) => {
    const result = supabaseEnvironmentSchema.safeParse({
      ...validEnvironment,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    });

    expect(result.success).toBe(false);
  });
});
