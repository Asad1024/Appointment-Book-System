import { createHmac, timingSafeEqual } from 'crypto';

const MAX_AGE_MS = 15 * 60 * 1000;

export type CalendarOwnerKind = 'provider' | 'user';

export type CalendarOwner = {
  kind: CalendarOwnerKind;
  id: string;
};

function secret(): string {
  return process.env.JWT_SECRET ?? process.env.CSRF_SECRET ?? 'dev-google-oauth-state';
}

/** @deprecated Prefer signCalendarOAuthState */
export function signGoogleOAuthState(providerId: string): string {
  return signCalendarOAuthState({ kind: 'provider', id: providerId });
}

/** @deprecated Prefer verifyCalendarOAuthState */
export function verifyGoogleOAuthState(state: string): string {
  const owner = verifyCalendarOAuthState(state);
  if (owner.kind !== 'provider') {
    throw new Error('Expected provider calendar OAuth state');
  }
  return owner.id;
}

export function signCalendarOAuthState(owner: CalendarOwner): string {
  const issuedAt = Date.now();
  const kind = owner.kind === 'user' ? 'u' : 'p';
  const payload = `${kind}:${owner.id}:${issuedAt}`;
  const sig = createHmac('sha256', secret()).update(payload).digest('hex');
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

export function verifyCalendarOAuthState(state: string): CalendarOwner {
  let decoded: string;
  try {
    decoded = Buffer.from(state, 'base64url').toString('utf8');
  } catch {
    throw new Error('Invalid OAuth state');
  }
  const parts = decoded.split(':');
  // New: kind:id:issuedAt:sig (4 parts) — id is UUID without colons
  // Legacy: id:issuedAt:sig (3 parts) treated as provider
  if (parts.length === 3) {
    const [providerId, issuedAtStr, sig] = parts;
    const payload = `${providerId}:${issuedAtStr}`;
    const expected = createHmac('sha256', secret()).update(payload).digest('hex');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new Error('Invalid OAuth state signature');
    }
    const issuedAt = Number(issuedAtStr);
    if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > MAX_AGE_MS) {
      throw new Error('OAuth state expired');
    }
    return { kind: 'provider', id: providerId };
  }
  if (parts.length !== 4) throw new Error('Invalid OAuth state');
  const [kindRaw, id, issuedAtStr, sig] = parts;
  const payload = `${kindRaw}:${id}:${issuedAtStr}`;
  const expected = createHmac('sha256', secret()).update(payload).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new Error('Invalid OAuth state signature');
  }
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > MAX_AGE_MS) {
    throw new Error('OAuth state expired');
  }
  if (kindRaw !== 'p' && kindRaw !== 'u') throw new Error('Invalid OAuth owner kind');
  return { kind: kindRaw === 'u' ? 'user' : 'provider', id };
}
