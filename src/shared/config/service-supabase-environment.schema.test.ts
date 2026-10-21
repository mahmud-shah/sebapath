import { describe, expect, it } from 'vitest';

import { serviceSupabaseEnvironmentSchema } from './service-supabase-environment.schema';

describe('service Supabase environment validation', () => {
  it('accepts a secret key', () => {
    expect(
      serviceSupabaseEnvironmentSchema.safeParse({
        SUPABASE_SECRET_KEY: 'sb_secret_test_fixture',
      }).success,
    ).toBe(true);
  });

  it('removes surrounding whitespace', () => {
    expect(
      serviceSupabaseEnvironmentSchema.parse({
        SUPABASE_SECRET_KEY: ' sb_secret_test_fixture ',
      }),
    ).toEqual({
      SUPABASE_SECRET_KEY: 'sb_secret_test_fixture',
    });
  });

  it.each([undefined, '', 'sb_publishable_test_fixture', 'sb_secret_', 'sb_secret_test fixture'])(
    'rejects an invalid secret key: %s',
    (key) => {
      expect(
        serviceSupabaseEnvironmentSchema.safeParse({
          SUPABASE_SECRET_KEY: key,
        }).success,
      ).toBe(false);
    },
  );
});
