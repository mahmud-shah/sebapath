import { z } from 'zod';

import { searchConfig } from '@/shared/config/search';

import { normalizeSearchText } from './normalize-search-text';

export const searchQuerySchema = z.strictObject({
  q: z
    .string()
    .max(searchConfig.maxQueryLength)
    .transform(normalizeSearchText)
    .pipe(z.string().min(1).max(searchConfig.maxQueryLength)),
});
