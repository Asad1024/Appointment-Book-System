import { isAllowedCorsOrigin } from './cors';

describe('isAllowedCorsOrigin', () => {
  const allowed = ['https://app.slotwise.com', 'http://localhost:3002'];

  it('allows exact matches', () => {
    expect(isAllowedCorsOrigin('https://app.slotwise.com', allowed)).toBe(true);
    expect(isAllowedCorsOrigin('http://localhost:3002', allowed)).toBe(true);
  });

  it('allows tenant subdomains of an allowed host', () => {
    expect(isAllowedCorsOrigin('https://acme.app.slotwise.com', allowed)).toBe(
      true,
    );
  });

  it('rejects unrelated origins', () => {
    expect(isAllowedCorsOrigin('https://evil.example', allowed)).toBe(false);
    expect(isAllowedCorsOrigin('http://localhost:3003', allowed)).toBe(false);
  });

  it('rejects invalid origin strings', () => {
    expect(isAllowedCorsOrigin('not-a-url', allowed)).toBe(false);
  });
});
