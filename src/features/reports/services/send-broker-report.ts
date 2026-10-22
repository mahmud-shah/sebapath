import { hospitalIdSchema } from '@/features/hospitals/utils/hospital-id.schema';
import { publicApiConfig } from '@/shared/config/public-api';
import { PublicApiError } from '@/shared/lib/http/public-api-error';

import type { BrokerReportInput } from '../types/broker-report-input';
import { brokerReportResponseSchema } from '../utils/broker-report-response.schema';
import { brokerReportSchema } from '../utils/broker-report.schema';

export async function sendBrokerReport(
  hospitalId: string,
  input: BrokerReportInput,
  signal?: AbortSignal,
): Promise<string> {
  const validatedHospitalId = hospitalIdSchema.parse(hospitalId);
  const validatedInput = brokerReportSchema.parse(input);

  if (signal?.aborted) {
    throw new DOMException('REQUEST_ABORTED', 'AbortError');
  }

  const controller = new AbortController();
  let timedOut = false;

  const abortFromCaller = () => {
    controller.abort();
  };

  signal?.addEventListener('abort', abortFromCaller, { once: true });

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, publicApiConfig.requestTimeoutMs);

  const path =
    `${publicApiConfig.hospitalsPath}/${encodeURIComponent(validatedHospitalId)}` +
    `/${publicApiConfig.reportsSegment}`;

  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: {
        Accept: publicApiConfig.jsonMediaType,
        'Content-Type': publicApiConfig.jsonMediaType,
      },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(validatedInput),
      signal: controller.signal,
    });

    if (!response.ok || response.status !== 201) {
      throw new PublicApiError('HTTP_ERROR', response.status);
    }

    const mediaType = response.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase();

    if (mediaType !== publicApiConfig.jsonMediaType) {
      throw new PublicApiError('INVALID_RESPONSE', response.status);
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch {
      throw new PublicApiError('INVALID_RESPONSE', response.status);
    }

    if (controller.signal.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    const result = brokerReportResponseSchema.safeParse(payload);

    if (!result.success) {
      throw new PublicApiError('INVALID_RESPONSE', response.status);
    }

    return result.data.data.report_id;
  } catch (error: unknown) {
    if (signal?.aborted) {
      throw new DOMException('REQUEST_ABORTED', 'AbortError');
    }

    if (timedOut) {
      throw new PublicApiError('REQUEST_TIMEOUT');
    }

    if (error instanceof PublicApiError) {
      throw error;
    }

    throw new PublicApiError('NETWORK_ERROR');
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', abortFromCaller);
  }
}
