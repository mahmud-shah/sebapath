import { z } from 'zod';

// Zod probes for eval support with `new Function`, which the Content-Security-Policy
// reports as a violation even though the error is caught.
z.config({ jitless: true });
