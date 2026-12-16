import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('HTTP');

export function requestLogger(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const debut = process.hrtime.bigint();

  response.on('finish', () => {
    const duree = Number(process.hrtime.bigint() - debut) / 1_000_000;
    const message = `${request.method} ${request.originalUrl} ${response.statusCode} ${duree.toFixed(1)} ms`;

    if (response.statusCode >= 500) {
      logger.error(message);
    } else if (response.statusCode >= 400) {
      logger.warn(message);
    } else {
      logger.log(message);
    }
  });

  next();
}
