export type ReportErrorKind = 'rate-limited' | 'rejected' | 'unavailable' | 'uncertain';

export type ReportFormState =
  | Readonly<{ status: 'idle' }>
  | Readonly<{ status: 'submitting' }>
  | Readonly<{ status: 'success'; reportId: string }>
  | Readonly<{ status: 'error'; kind: ReportErrorKind }>;
