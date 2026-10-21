import { z } from 'zod';

export const testIdSchema = z.uuid().transform((testId) => testId.toLowerCase());
