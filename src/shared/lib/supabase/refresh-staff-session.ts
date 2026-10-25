import 'server-only';

import { NextResponse, type NextRequest } from 'next/server';

import { createStaffServerClient } from './create-staff-server-client';

export async function refreshStaffSession(request: NextRequest) {
  const pendingResponse = new NextResponse();

  pendingResponse.headers.set(
    'Cache-Control',
    'private, no-cache, no-store, must-revalidate, max-age=0',
  );
  pendingResponse.headers.set('Expires', '0');
  pendingResponse.headers.set('Pragma', 'no-cache');

  const client = createStaffServerClient({
    getAll: () => request.cookies.getAll(),

    setAll: (cookies, headers) => {
      for (const { name, value, options } of cookies) {
        request.cookies.set(name, value);
        pendingResponse.cookies.set(name, value, options);
      }

      for (const [name, value] of Object.entries(headers)) {
        pendingResponse.headers.set(name, value);
      }
    },
  });

  await client.auth.getClaims();

  const response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  for (const cookie of pendingResponse.cookies.getAll()) {
    response.cookies.set(cookie);
  }

  for (const [name, value] of pendingResponse.headers) {
    if (name.toLowerCase() === 'set-cookie' || name.startsWith('x-middleware-')) {
      continue;
    }

    response.headers.set(name, value);
  }

  return response;
}
