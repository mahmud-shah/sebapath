export class ReportSubmissionError extends Error {
  constructor(
    public readonly code:
      | 'HOSPITAL_NOT_FOUND'
      | 'REPORT_ROOM_UNAVAILABLE'
      | 'REPORT_RATE_LIMITED'
      | 'INVALID_REPORT_BODY',
  ) {
    super(code);
    this.name = 'ReportSubmissionError';
  }
}
