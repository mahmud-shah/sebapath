export class RequestBodyError extends Error {
  constructor(
    public readonly code: 'UNSUPPORTED_MEDIA_TYPE' | 'BODY_TOO_LARGE' | 'INVALID_JSON',
    public readonly status: 400 | 413 | 415,
  ) {
    super(code);
    this.name = 'RequestBodyError';
  }
}
