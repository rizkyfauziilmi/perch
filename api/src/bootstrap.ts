import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

export function configureApp(app: NestExpressApplication): void {
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.set('trust proxy', 1);
}
