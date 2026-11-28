// Load apps/api/.env for local runs. Real environment variables take precedence.
import 'dotenv/config';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = configureApp(app);
  await app.listen(config.PORT);
  Logger.log(`API listening on http://localhost:${config.PORT}/api/v1`, 'Bootstrap');
}
await bootstrap();
