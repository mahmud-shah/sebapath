import { z } from 'zod';

import { publicTestSummarySchema } from '@/features/tests/utils/public-test-summary.schema';
import { searchConfig } from '@/shared/config/search';

export function createSearchResultsSchema(hospitalId: string) {
  return z
    .object({
      data: z
        .array(
          publicTestSummarySchema.extend({
            score: z.number().finite().nonnegative(),
          }),
        )
        .max(searchConfig.resultLimit),
      meta: z.object({
        limit: z.literal(searchConfig.resultLimit),
        has_more: z.boolean(),
      }),
    })
    .refine((result) => result.data.every((test) => test.hospital_id === hospitalId), {
      message: 'SEARCH_HOSPITAL_MISMATCH',
    });
}
