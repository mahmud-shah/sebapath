export const apiConfig = {
  databaseTimeoutMs: 10_000,
  responseHeaders: {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  },
} as const;
