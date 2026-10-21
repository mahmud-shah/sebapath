import { hospitalIdSchema } from '@/features/hospitals/utils/hospital-id.schema';
import { submitBrokerReport } from '@/features/reports/services/submit-broker-report';
import { ReportSubmissionError } from '@/features/reports/types/report-submission-error';
import { brokerReportSchema } from '@/features/reports/utils/broker-report.schema';
import { apiConfig } from '@/shared/config/api';
import { reportsConfig } from '@/shared/config/reports';
import { readLimitedJson } from '@/shared/lib/http/read-limited-json';
import { RequestBodyError } from '@/shared/lib/http/request-body-error';

export async function POST(
  request: Request,
  context: RouteContext<'/api/hospitals/[hospitalId]/reports'>,
): Promise<Response> {
  try {
    const params = await context.params;
    const hospitalId = hospitalIdSchema.safeParse(params.hospitalId);

    if (!hospitalId.success) {
      return Response.json(
        { error: { code: 'INVALID_HOSPITAL_ID' } },
        { status: 400, headers: apiConfig.responseHeaders },
      );
    }

    const body = await readLimitedJson(request, reportsConfig.maxBodyBytes);
    const input = brokerReportSchema.safeParse(body);

    if (!input.success) {
      return Response.json(
        { error: { code: 'INVALID_REPORT_BODY' } },
        { status: 400, headers: apiConfig.responseHeaders },
      );
    }

    const reportId = await submitBrokerReport(hospitalId.data, input.data);

    return Response.json(
      { data: { report_id: reportId } },
      { status: 201, headers: apiConfig.responseHeaders },
    );
  } catch (error: unknown) {
    if (error instanceof RequestBodyError) {
      return Response.json(
        { error: { code: error.code } },
        { status: error.status, headers: apiConfig.responseHeaders },
      );
    }

    if (error instanceof ReportSubmissionError) {
      const headers = {
        ...apiConfig.responseHeaders,
        ...(error.code === 'REPORT_RATE_LIMITED'
          ? {
              'Retry-After': String(reportsConfig.rateLimitRetryAfterSeconds),
            }
          : {}),
      };

      return Response.json(
        { error: { code: error.code } },
        {
          status: reportsConfig.errorStatuses[error.code],
          headers,
        },
      );
    }

    return Response.json(
      { error: { code: 'REPORT_SUBMISSION_UNAVAILABLE' } },
      { status: 503, headers: apiConfig.responseHeaders },
    );
  }
}
