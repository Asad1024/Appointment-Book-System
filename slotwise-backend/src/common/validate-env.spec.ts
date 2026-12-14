import {
  assertValidSecrets,
  isPlaceholderSecret,
  isSwaggerEnabled,
  validateRequiredSecrets,
} from './validate-env';

describe('validate-env', () => {
  const strongA = 'prod-jwt-secret-value-32chars-min!!';
  const strongB = 'prod-refresh-secret-value-32chars!';
  const strongC = 'prod-csrf-secret-value-32chars-min';

  describe('isPlaceholderSecret', () => {
    it('detects empty and documented placeholders', () => {
      expect(isPlaceholderSecret('')).toBe(true);
      expect(isPlaceholderSecret('change-me-in-production')).toBe(true);
      expect(isPlaceholderSecret('dev-secret-change-me')).toBe(true);
      expect(isPlaceholderSecret('csrf-dev-secret')).toBe(true);
      expect(isPlaceholderSecret(strongA)).toBe(false);
    });
  });

  describe('isSwaggerEnabled', () => {
    it('defaults on outside production', () => {
      expect(isSwaggerEnabled({ NODE_ENV: 'development' })).toBe(true);
      expect(isSwaggerEnabled({ NODE_ENV: 'test' })).toBe(true);
      expect(isSwaggerEnabled({})).toBe(true);
    });

    it('defaults off in production', () => {
      expect(isSwaggerEnabled({ NODE_ENV: 'production' })).toBe(false);
    });

    it('respects explicit SWAGGER_ENABLED overrides', () => {
      expect(
        isSwaggerEnabled({ NODE_ENV: 'production', SWAGGER_ENABLED: 'true' }),
      ).toBe(true);
      expect(
        isSwaggerEnabled({ NODE_ENV: 'development', SWAGGER_ENABLED: 'false' }),
      ).toBe(false);
    });
  });

  describe('validateRequiredSecrets', () => {
    it('accepts placeholders in non-production', () => {
      const result = validateRequiredSecrets({
        NODE_ENV: 'development',
        JWT_SECRET: 'change-me-in-production',
        JWT_REFRESH_SECRET: 'change-me-refresh-secret',
        CSRF_SECRET: 'change-me-csrf-secret',
      });
      expect(result.ok).toBe(true);
    });

    it('rejects missing JWT_SECRET', () => {
      const result = validateRequiredSecrets({ NODE_ENV: 'development' });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some((e) => e.includes('JWT_SECRET'))).toBe(true);
      }
    });

    it('rejects placeholders in production', () => {
      const result = validateRequiredSecrets({
        NODE_ENV: 'production',
        JWT_SECRET: 'change-me-in-production',
        JWT_REFRESH_SECRET: 'change-me-refresh-secret',
        CSRF_SECRET: 'change-me-csrf-secret',
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.length).toBeGreaterThan(0);
      }
    });

    it('rejects identical jwt/refresh secrets in production', () => {
      const result = validateRequiredSecrets({
        NODE_ENV: 'production',
        JWT_SECRET: strongA,
        JWT_REFRESH_SECRET: strongA,
        CSRF_SECRET: strongC,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(
          result.errors.some((e) => e.includes('JWT_REFRESH_SECRET must differ')),
        ).toBe(true);
      }
    });

    it('accepts strong distinct secrets in production', () => {
      const result = validateRequiredSecrets({
        NODE_ENV: 'production',
        JWT_SECRET: strongA,
        JWT_REFRESH_SECRET: strongB,
        CSRF_SECRET: strongC,
      });
      expect(result).toEqual({
        ok: true,
        jwtSecret: strongA,
        jwtRefreshSecret: strongB,
        csrfSecret: strongC,
      });
    });

    it('falls back refresh/csrf to jwt in development when omitted', () => {
      const result = validateRequiredSecrets({
        NODE_ENV: 'development',
        JWT_SECRET: 'local-dev-secret',
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.jwtRefreshSecret).toBe('local-dev-secret');
        expect(result.csrfSecret).toBe('local-dev-secret');
      }
    });
  });

  describe('assertValidSecrets', () => {
    it('throws a readable error when invalid', () => {
      expect(() =>
        assertValidSecrets({
          NODE_ENV: 'production',
          JWT_SECRET: 'short',
        }),
      ).toThrow(/Invalid security environment/);
    });
  });
});
