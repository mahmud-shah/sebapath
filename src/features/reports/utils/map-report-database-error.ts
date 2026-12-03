import { ReportSubmissionError } from '../types/report-submission-error';

export function mapReportDatabaseError(error: {
  code: string;
  message: string;
}): ReportSubmissionError | null {
  if (error.code === 'P0002' && error.message === 'HOSPITAL_NOT_FOUND') {
    return new ReportSubmissionError('HOSPITAL_NOT_FOUND');
  }

  if (error.code === '22023' && error.message === 'REPORT_ROOM_UNAVAILABLE') {
    return new ReportSubmissionError('REPORT_ROOM_UNAVAILABLE');
  }

  if (error.code === 'P0001' && error.message === 'REPORT_RATE_LIMITED') {
    return new ReportSubmissionError('REPORT_RATE_LIMITED');
  }

  if (
    error.code === '22023' &&
    (error.message === 'INVALID_REPORT_CATEGORY' || error.message === 'INVALID_REPORT_LOCATION')
  ) {
    return new ReportSubmissionError('INVALID_REPORT_BODY');
  }

  return null;
}
