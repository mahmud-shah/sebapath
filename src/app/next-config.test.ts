import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadHeaders(environment: Record<string, string | undefined>) {
  vi.resetModules();

  for (const [name, value] of Object.entries(environment)) {
    vi.stubEnv(name, value);
  }

  const { default: nextConfig } = await import('../../next.config');

  return nextConfig.headers?.();
}

async function siteHeaders(environment: Record<string, string | undefined> = {}) {
  const rules = await loadHeaders({
    NODE_ENV: 'production',
    NEXT_PUBLIC_SUPABASE_URL: 'https://project-ref.supabase.co',
    ...environment,
  });
  const rule = rules?.find(({ source }) => source === '/:path*');

  return Object.fromEntries(rule?.headers.map(({ key, value }) => [key, value]) ?? []);
}

function directives(policy: string | undefined) {
  return policy?.split('; ') ?? [];
}

describe('next config', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('stops browsers from caching the service worker script', async () => {
    const rules = await loadHeaders({
      NODE_ENV: 'production',
      NEXT_PUBLIC_SUPABASE_URL: 'https://project-ref.supabase.co',
    });

    expect(rules?.find(({ source }) => source === '/sw.js')).toEqual({
      source: '/sw.js',
      headers: [
        { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
      ],
    });
  });

  it('applies the security headers to every path', async () => {
    expect(await siteHeaders()).toEqual({
      'Content-Security-Policy': expect.any(String),
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
    });
  });

  it('allows only this site and the Supabase project in production', async () => {
    const headers = await siteHeaders({
      NEXT_PUBLIC_SUPABASE_URL: 'https://project-ref.supabase.co/some/path',
    });

    expect(directives(headers['Content-Security-Policy'])).toEqual([
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self' https://project-ref.supabase.co",
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ]);
  });

  it('allows eval only for the development server', async () => {
    const headers = await siteHeaders({ NODE_ENV: 'development' });

    expect(directives(headers['Content-Security-Policy'])).toContain(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    );
  });

  it('refuses to build without the Supabase URL', async () => {
    await expect(siteHeaders({ NEXT_PUBLIC_SUPABASE_URL: '' })).rejects.toThrow(
      'NEXT_PUBLIC_SUPABASE_URL is required',
    );
  });
});
