/**
 * Startup env validation for auth secrets and related security flags.
 * Production rejects missing/placeholder secrets; development allows placeholders
 * but never silent empty values.
 */

const PLACEHOLDER_SECRETS = new Set([
  '',
  'change-me',
  'change-me-in-production',
  'change-me-refresh-secret',
  'change-me-csrf-secret',
  'dev-secret-change-me',
  'csrf-dev-secret',
  'secret',
  'password',
]);

export type EnvValidationResult =
  | {
      ok: true;
      jwtSecret: string;
      jwtRefreshSecret: string;
      csrfSecret: string;
    }
  | {
      ok: false;
      errors: string[];
    };

function trimEnv(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function isPlaceholderSecret(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return true;
  if (PLACEHOLDER_SECRETS.has(normalized)) return true;
  if (normalized.startsWith('change-me')) return true;
  return false;
}

export function isProductionNodeEnv(nodeEnv = process.env.NODE_ENV): boolean {
  return (nodeEnv ?? '').toLowerCase() === 'production';
}

/**
 * Swagger is ON in non-production unless SWAGGER_ENABLED=false.
 * In production it is OFF unless SWAGGER_ENABLED=true.
 */
export function isSwaggerEnabled(
  env: { NODE_ENV?: string; SWAGGER_ENABLED?: string } = process.env,
): boolean {
  const flag = (env.SWAGGER_ENABLED ?? '').trim().toLowerCase();
  if (flag === 'true' || flag === '1' || flag === 'yes') return true;
  if (flag === 'false' || flag === '0' || flag === 'no') return false;
  return !isProductionNodeEnv(env.NODE_ENV);
}

export function validateRequiredSecrets(
  env: NodeJS.ProcessEnv = process.env,
): EnvValidationResult {
  const production = isProductionNodeEnv(env.NODE_ENV);
  const jwtSecret = trimEnv(env.JWT_SECRET);
  const jwtRefreshSecret = trimEnv(env.JWT_REFRESH_SECRET) || jwtSecret;
  const csrfSecret = trimEnv(env.CSRF_SECRET) || jwtSecret;

  const errors: string[] = [];

  if (!jwtSecret) {
    errors.push('JWT_SECRET is required');
  } else if (production && isPlaceholderSecret(jwtSecret)) {
    errors.push('JWT_SECRET must be a strong non-placeholder value in production');
  } else if (production && jwtSecret.length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters in production');
  }

  if (!jwtRefreshSecret) {
    errors.push('JWT_REFRESH_SECRET is required (or set JWT_SECRET as fallback)');
  } else if (production && isPlaceholderSecret(jwtRefreshSecret)) {
    errors.push(
      'JWT_REFRESH_SECRET must be a strong non-placeholder value in production',
    );
  } else if (production && jwtRefreshSecret.length < 32) {
    errors.push('JWT_REFRESH_SECRET must be at least 32 characters in production');
  }

  if (!csrfSecret) {
    errors.push('CSRF_SECRET is required (or set JWT_SECRET as fallback)');
  } else if (production && isPlaceholderSecret(csrfSecret)) {
    errors.push('CSRF_SECRET must be a strong non-placeholder value in production');
  } else if (production && csrfSecret.length < 32) {
    errors.push('CSRF_SECRET must be at least 32 characters in production');
  }

  if (production && jwtSecret && jwtRefreshSecret && jwtSecret === jwtRefreshSecret) {
    errors.push('JWT_REFRESH_SECRET must differ from JWT_SECRET in production');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    jwtSecret,
    jwtRefreshSecret,
    csrfSecret,
  };
}

/** Throws if secrets are invalid. Call once during API bootstrap. */
export function assertValidSecrets(env: NodeJS.ProcessEnv = process.env): {
  jwtSecret: string;
  jwtRefreshSecret: string;
  csrfSecret: string;
} {
  const result = validateRequiredSecrets(env);
  if (!result.ok) {
    throw new Error(`Invalid security environment:\n- ${result.errors.join('\n- ')}`);
  }
  return {
    jwtSecret: result.jwtSecret,
    jwtRefreshSecret: result.jwtRefreshSecret,
    csrfSecret: result.csrfSecret,
  };
}
