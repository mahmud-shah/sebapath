import { PublicApiError } from '@/shared/lib/http/public-api-error';

import type { ReportErrorKind } from '../types/report-form-state';

export function getReportErrorKind(error: unknown): ReportErrorKind {
  if (error instanceof PublicApiError && error.code === 'HTTP_ERROR') {
    if (error.status === 429) {
      return 'rate-limited';
    }

    if (error.status === 404) {
      return 'unavailable';
    }

    if (error.status === 400 || error.status === 413 || error.status === 415) {
      return 'rejected';
    }
  }

  return 'uncertain';
}
