export class PublicApiError extends Error {
  constructor(
    public readonly code: 'HTTP_ERROR' | 'INVALID_RESPONSE' | 'NETWORK_ERROR' | 'REQUEST_TIMEOUT',
    public readonly status: number | null = null,
  ) {
    super(code);
    this.name = 'PublicApiError';
  }
}
