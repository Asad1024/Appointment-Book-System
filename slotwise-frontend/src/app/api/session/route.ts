import { NextRequest, NextResponse } from 'next/server';
import {
  WEB_SESSION_COOKIE,
  createWebSessionValue,
  getWebSessionSecret,
} from '@/lib/web-session';

const STAFF_LIKE = new Set([
  'org_admin',
  'location_manager',
  'provider',
  'super_admin',
]);

function cookieOptions(maxAge: number) {
  const secure =
    process.env.NODE_ENV === 'production' ||
    (process.env.NEXT_PUBLIC_WEB_URL ?? '').startsWith('https://');
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure,
    path: '/',
    maxAge,
  };
}

/**
 * Absolute API base for server-to-server calls. NEXT_PUBLIC_API_URL may be the
 * relative /api/backend proxy path, which only works from the browser.
 */
function apiBaseUrl(): string {
  const publicUrl = process.env.NEXT_PUBLIC_API_URL?.trim() ?? '';
  return (
    process.env.API_INTERNAL_URL?.trim() ||
    process.env.API_PROXY_TARGET?.trim() ||
    (/^https?:\/\//i.test(publicUrl) ? publicUrl : '') ||
    'http://localhost:3003'
  ).replace(/\/+$/, '');
}

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

/**
 * Establish the web-origin gate cookie after an API sign-in. The browser sends
 * the short-lived ticket the API returned; we check it with the API before
 * issuing a cookie, so a caller cannot mint a gate for a role it does not hold.
 */
export async function POST(req: NextRequest) {
  let body: { ticket?: unknown } = {};
  try {
    body = (await req.json()) as { ticket?: unknown };
  } catch {
    return fail(400, 'Invalid JSON');
  }
  const ticket = typeof body.ticket === 'string' ? body.ticket.trim() : '';
  if (!ticket) return fail(400, 'Missing sign-in ticket');

  let secret: string;
  try {
    secret = getWebSessionSecret();
  } catch {
    return fail(500, 'WEB_SESSION_SECRET is not configured on the web server');
  }

  let verified: { userId?: unknown; role?: unknown };
  try {
    const res = await fetch(`${apiBaseUrl()}/auth/web-gate/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
      cache: 'no-store',
    });
    if (res.status === 401 || res.status === 400) {
      return fail(401, 'Sign-in ticket is invalid or expired');
    }
    if (!res.ok) return fail(502, `API rejected the sign-in ticket (${res.status})`);
    verified = (await res.json()) as { userId?: unknown; role?: unknown };
  } catch {
    return fail(502, `Web server cannot reach the API at ${apiBaseUrl()}`);
  }

  const role = typeof verified.role === 'string' ? verified.role : '';
  const userId = typeof verified.userId === 'string' ? verified.userId : '';
  if (!STAFF_LIKE.has(role) || !userId) {
    return fail(403, 'Account has no staff access');
  }

  const value = await createWebSessionValue(role, secret, undefined, userId);
  const res = NextResponse.json({ ok: true, role });
  res.cookies.set(WEB_SESSION_COOKIE, value, cookieOptions(60 * 60 * 12));
  return res;
}

/** Clear web-origin gate cookie on logout. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(WEB_SESSION_COOKIE, '', { ...cookieOptions(0), maxAge: 0 });
  return res;
}
