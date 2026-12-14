/** Web-origin session gate (JWT cookies live on API host only). */

export const WEB_SESSION_COOKIE = 'sw_gate';

export type WebSessionPayload = {
  role: string;
  exp: number; // unix seconds
  /** API user id the gate was issued for (absent on gates issued before tickets). */
  sub?: string;
};

const ADMIN_ROLES = new Set(['org_admin', 'location_manager']);
const PROVIDER_ROLES = new Set(['provider']);
const PLATFORM_ROLES = new Set(['super_admin']);

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  const binary = atob(padded + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function textEncoder() {
  return new TextEncoder();
}

async function hmacSign(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder().encode(message));
  return base64UrlEncode(new Uint8Array(sig));
}

async function hmacVerify(secret: string, message: string, signature: string): Promise<boolean> {
  const expected = await hmacSign(secret, message);
  if (expected.length !== signature.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) {
    mismatch |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  return mismatch === 0;
}

export function getWebSessionSecret(): string {
  const fromEnv =
    process.env.WEB_SESSION_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    '';
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('WEB_SESSION_SECRET is required in production');
  }
  return 'dev-web-session-secret-change-me';
}

export async function createWebSessionValue(
  role: string,
  secret: string,
  ttlSeconds = 60 * 60 * 12,
  sub?: string,
): Promise<string> {
  const payload: WebSessionPayload = {
    role,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    ...(sub ? { sub } : {}),
  };
  const body = base64UrlEncode(textEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSign(secret, body);
  return `${body}.${sig}`;
}

export async function parseWebSessionValue(
  value: string | undefined | null,
  secret: string,
): Promise<WebSessionPayload | null> {
  if (!value) return null;
  const [body, sig] = value.split('.');
  if (!body || !sig) return null;
  if (!(await hmacVerify(secret, body, sig))) return null;
  try {
    const json = new TextDecoder().decode(base64UrlDecode(body));
    const payload = JSON.parse(json) as WebSessionPayload;
    if (!payload?.role || typeof payload.exp !== 'number') return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function loginPathForProtectedArea(pathname: string): string {
  if (pathname.startsWith('/platform')) {
    return `/platform/login?next=${encodeURIComponent(pathname)}`;
  }
  if (pathname.startsWith('/provider')) {
    return `/staff/login?next=${encodeURIComponent(pathname)}`;
  }
  return `/admin/login?next=${encodeURIComponent(pathname)}`;
}

export function isProtectedStaffPath(pathname: string): boolean {
  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/')) return false;
  if (pathname === '/platform/login' || pathname.startsWith('/platform/login/')) return false;
  if (pathname === '/provider/login' || pathname.startsWith('/provider/login/')) return false;
  return (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/provider') ||
    pathname.startsWith('/platform')
  );
}

export function roleAllowedForPath(pathname: string, role: string): boolean {
  if (pathname.startsWith('/platform')) return PLATFORM_ROLES.has(role);
  if (pathname.startsWith('/provider')) return PROVIDER_ROLES.has(role);
  if (pathname.startsWith('/admin')) return ADMIN_ROLES.has(role);
  return false;
}
