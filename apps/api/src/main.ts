import 'reflect-metadata';
import { env } from './configuration/env';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/exception.filter';
import { requestIdMiddleware } from './common/request-id.middleware';
import { UPLOAD_DIR } from './integrations/images/image-storage.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(cookieParser());
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.enableCors({ origin: [env.WEB_URL], credentials: true });
  app.useStaticAssets(UPLOAD_DIR, { prefix: '/uploads', maxAge: '7d' });
  app.enableShutdownHooks();
  const port = env.PORT ?? env.API_PORT;
  await app.listen(port);
  Logger.log(`CareShelf API listening on http://localhost:${port}`, 'Bootstrap');
}
bootstrap();
