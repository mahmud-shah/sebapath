import { describe, expect, it } from 'vitest';
import { z } from 'zod';

describe('client instrumentation', () => {
  it('turns off the Zod eval probe before the app runs', async () => {
    z.config({ jitless: false });

    await import('./instrumentation-client');

    expect(z.config().jitless).toBe(true);
  });
});
