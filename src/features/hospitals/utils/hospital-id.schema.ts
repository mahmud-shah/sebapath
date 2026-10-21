import { z } from 'zod';

export const hospitalIdSchema = z.uuid().transform((hospitalId) => hospitalId.toLowerCase());
