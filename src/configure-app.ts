import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ValidationError } from 'class-validator';
import type { Express } from 'express';
import helmet from 'helmet';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter';
import { requestLogger } from './common/middleware/request-logger.middleware';
import {
  CORS_ALLOWED_HEADERS,
  CORS_EXPOSED_HEADERS,
  CORS_METHODS,
  parseClientOrigins,
} from './config/security.config';

function collectValidationMessages(
  errors: ValidationError[],
  parentPath = '',
): string[] {
  return errors.flatMap((error) => {
    const path = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;

    const messages = Object.entries(error.constraints ?? {}).map(
      ([constraint, message]) =>
        constraint === 'whitelistValidation'
          ? `La propriété « ${path} » n'est pas autorisée.`
          : message,
    );

    return [
      ...messages,
      ...collectValidationMessages(error.children ?? [], path),
    ];
  });
}

export function configureApp(app: INestApplication): void {
  const configService = app.get(ConfigService);

  const trustedProxyHops = Number(
    configService.get<number | string>('TRUST_PROXY_HOPS') ?? 0,
  );

  if (trustedProxyHops > 0) {
    const expressApp = app.getHttpAdapter().getInstance() as Express;
    expressApp.set('trust proxy', trustedProxyHops);
  }

  app.use(requestLogger);

  app.use(helmet());

  app.enableCors({
    origin: parseClientOrigins(configService.getOrThrow<string>('CLIENT_URL')),
    methods: CORS_METHODS,
    allowedHeaders: CORS_ALLOWED_HEADERS,
    exposedHeaders: CORS_EXPOSED_HEADERS,
    credentials: false,
  });

  app.setGlobalPrefix('api');

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      validationError: {
        target: false,
        value: false,
      },
      exceptionFactory: (errors: ValidationError[]) =>
        new BadRequestException(collectValidationMessages(errors)),
    }),
  );

  app.useGlobalFilters(new ProblemDetailsFilter());
}
