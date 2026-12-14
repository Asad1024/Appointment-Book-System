import { JwtService } from '@nestjs/jwt';
import { STAFF_ROLES, UserRole } from '@pkg/shared-types';

/**
 * Short-lived ticket the web app exchanges (server-to-server) for its own
 * `sw_gate` cookie. Only the API can mint one, and only for a signed-in staff
 * user, so the web origin can no longer be talked into a gate for any role.
 */
export const WEB_GATE_TICKET_TYPE = 'web_gate';
const WEB_GATE_TICKET_TTL = '2m';

function ticketSecret(): string {
  const base = (process.env.JWT_SECRET ?? '').trim();
  if (!base) throw new Error('JWT_SECRET is required');
  // Distinct key so a ticket can never verify as an access or refresh token.
  return `${base}:web-gate-ticket`;
}

export function isStaffRole(role: string): boolean {
  return STAFF_ROLES.includes(role as UserRole);
}

export function signWebGateTicket(
  jwt: JwtService,
  user: { id: string; role: string },
): string | undefined {
  if (!isStaffRole(user.role)) return undefined;
  return jwt.sign(
    { sub: user.id, role: user.role, type: WEB_GATE_TICKET_TYPE },
    { secret: ticketSecret(), expiresIn: WEB_GATE_TICKET_TTL },
  );
}

export function verifyWebGateTicket(
  jwt: JwtService,
  ticket: string,
): { sub: string; role: string } | null {
  try {
    const payload = jwt.verify(ticket, { secret: ticketSecret() }) as {
      sub?: unknown;
      role?: unknown;
      type?: unknown;
    };
    if (payload.type !== WEB_GATE_TICKET_TYPE) return null;
    if (typeof payload.sub !== 'string' || typeof payload.role !== 'string') return null;
    return { sub: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}
