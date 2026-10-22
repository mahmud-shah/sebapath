import { z } from 'zod';

import { publicApiConfig } from '@/shared/config/public-api';
import { fetchPublicJson } from '@/shared/lib/http/fetch-public-json';

import { planChecklistSchema, type PlanChecklistSource } from '../utils/plan-checklist.schema';

export type PlanChecklistResult = Readonly<{
  sources: readonly PlanChecklistSource[];
  failedTestIds: readonly string[];
}>;

export async function fetchPlanChecklist(
  hospitalId: string,
  testIds: readonly string[],
  signal: AbortSignal,
): Promise<PlanChecklistResult> {
  const sources: PlanChecklistSource[] = [];
  const failedTestIds: string[] = [];

  for (const testId of new Set(testIds)) {
    if (signal.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    const responseSchema = z.object({
      data: planChecklistSchema.refine(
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
