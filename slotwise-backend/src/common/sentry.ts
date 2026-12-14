import * as Sentry from '@sentry/node';

/** Optional Sentry bootstrap for the Nest API. No-op without SENTRY_DSN. */
export function initApiSentry() {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
  });
  return true;
}

export function captureApiException(error: unknown, context?: Record<string, unknown>) {
  if (!process.env.SENTRY_DSN?.trim()) return;
  Sentry.captureException(error, context ? { extra: context } : undefined);
}
