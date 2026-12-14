import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { GlobalHttpExceptionFilter } from './common/http-exception.filter';
import { isAllowedCorsOrigin } from './common/cors';
import { loadEnvFiles } from './common/load-env';
import { assertValidSecrets, isSwaggerEnabled } from './common/validate-env';
import { initApiSentry } from './common/sentry';

async function bootstrap() {
  loadEnvFiles();
  initApiSentry();
  const secrets = assertValidSecrets();
  // Ensure dependent modules read normalized values (no empty refresh/csrf).
  process.env.JWT_SECRET = secrets.jwtSecret;
  process.env.JWT_REFRESH_SECRET = secrets.jwtRefreshSecret;
  process.env.CSRF_SECRET = secrets.csrfSecret;

  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
    rawBody: true,
  });

  app.use(
    helmet({
      // API serves JSON; CSP is mainly for browsers hitting docs/HTML.
      contentSecurityPolicy: isSwaggerEnabled()
        ? {
            useDefaults: true,
            directives: {
              'script-src': ["'self'", "'unsafe-inline'"],
              'style-src': ["'self'", "'unsafe-inline'"],
              'img-src': ["'self'", 'data:', 'https:'],
            },
          }
        : false,
      // Cross-origin frontend (WEB_URL) calls this API with cookies.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    }),
  );
  app.use(cookieParser());
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  const corsOrigins = process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean) ?? [
    'http://localhost:3002',
    'http://127.0.0.1:3002',
  ];
  const isDev = process.env.NODE_ENV !== 'production';
  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (isAllowedCorsOrigin(origin, corsOrigins)) {
        callback(null, true);
        return;
      }
      if (
        isDev &&
        (
          /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin) ||
          /^https?:\/\/([a-z0-9-]+\.)*lvh\.me(:\d+)?$/i.test(origin)
        )
      ) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  });

  const swaggerOn = isSwaggerEnabled();
  if (swaggerOn) {
    const config = new DocumentBuilder()
      .setTitle('Appointment Booking API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  const port = Number(process.env.API_PORT) || 3003;
  await app.listen(port);
  console.log(`API running on http://localhost:${port}`);
  if (swaggerOn) {
    console.log(`Swagger: http://localhost:${port}/api/docs`);
  }
}

bootstrap().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
