import { JwtService } from '@nestjs/jwt';
import { signWebGateTicket, verifyWebGateTicket } from './web-gate-ticket';

describe('web gate ticket', () => {
  const previous = process.env.JWT_SECRET;
  let jwt: JwtService;

  beforeAll(() => {
    process.env.JWT_SECRET = 'unit-test-jwt-secret-that-is-long-enough';
    jwt = new JwtService({ secret: process.env.JWT_SECRET });
  });

  afterAll(() => {
    process.env.JWT_SECRET = previous;
  });

  it('issues a ticket only for staff roles', () => {
    expect(signWebGateTicket(jwt, { id: 'u1', role: 'org_admin' })).toEqual(expect.any(String));
    expect(signWebGateTicket(jwt, { id: 'u2', role: 'customer' })).toBeUndefined();
  });

  it('round-trips user id and role', () => {
    const ticket = signWebGateTicket(jwt, { id: 'u1', role: 'provider' })!;
    expect(verifyWebGateTicket(jwt, ticket)).toEqual({ sub: 'u1', role: 'provider' });
  });

  it('rejects tampered tickets and plain access tokens', () => {
    const ticket = signWebGateTicket(jwt, { id: 'u1', role: 'org_admin' })!;
    expect(verifyWebGateTicket(jwt, `${ticket}x`)).toBeNull();
    // An access token is signed with the base secret, not the ticket key.
    const access = jwt.sign({ sub: 'u1', role: 'super_admin' });
    expect(verifyWebGateTicket(jwt, access)).toBeNull();
  });

  it('cannot be used as an access token', () => {
    const ticket = signWebGateTicket(jwt, { id: 'u1', role: 'org_admin' })!;
    expect(() => jwt.verify(ticket)).toThrow();
  });
});
