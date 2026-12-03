import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ValidationError } from 'class-validator';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter';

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
