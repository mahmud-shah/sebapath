import { z } from 'zod';

import { publicApiConfig } from '@/shared/config/public-api';
import { fetchPublicJson } from '@/shared/lib/http/fetch-public-json';

const planTestSchema = z.object({
  test_id: z.uuid(),
  hospital_id: z.uuid(),
  name_bn: z.string().min(1),
  name_en: z.string().min(1),
});

export async function fetchPlanTest(hospitalId: string, testId: string, signal: AbortSignal) {
  const responseSchema = z.object({
    data: planTestSchema.refine(
      (test) => test.hospital_id === hospitalId && test.test_id === testId,
    ),
  });

  const response = await fetchPublicJson(
    `${publicApiConfig.hospitalsPath}/${encodeURIComponent(hospitalId)}/tests/${encodeURIComponent(testId)}`,
    responseSchema,
    signal,
  );

  return response.data;
}
