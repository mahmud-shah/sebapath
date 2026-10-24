import { z } from 'zod';

import { publicApiConfig } from '@/shared/config/public-api';
import { fetchPublicJson } from '@/shared/lib/http/fetch-public-json';

import { planLocationSchema, type PlanLocationRecord } from '../utils/plan-location.schema';

export type PlanLocationsResult = Readonly<{
  sources: readonly PlanLocationRecord[];
  failedTestIds: readonly string[];
}>;

export async function fetchPlanLocations(
  hospitalId: string,
  testIds: readonly string[],
  signal: AbortSignal,
): Promise<PlanLocationsResult> {
  const sources: PlanLocationRecord[] = [];
  const failedTestIds: string[] = [];

  for (const testId of new Set(testIds)) {
    if (signal.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    const responseSchema = z.object({
      data: planLocationSchema.refine(
        (test) => test.hospital_id === hospitalId && test.test_id === testId,
      ),
    });

    try {
      const response = await fetchPublicJson(
        `${publicApiConfig.hospitalsPath}/${encodeURIComponent(hospitalId)}/tests/${encodeURIComponent(testId)}`,
        responseSchema,
        signal,
      );

      sources.push(response.data);
    } catch {
      if (signal.aborted) {
        throw new DOMException('REQUEST_ABORTED', 'AbortError');
      }

      failedTestIds.push(testId);
    }
  }

  if (signal.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  return { sources, failedTestIds };
}
