import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { toNodeHandler } from 'better-auth/node';
import type { NextFunction, Request, Response } from 'express';
import { AUTH, type Auth } from './auth/auth.factory.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { APP_CONFIG, type AppConfig } from './config/app-config.js';
import { ConfiguredIoAdapter } from './realtime/socket-io.adapter.js';

/** Global HTTP setup. Shared by main.ts and the e2e tests so they behave the same. */
export function configureApp(app: INestApplication): AppConfig {
  const config = app.get<AppConfig>(APP_CONFIG);

  // CORS first, so Better Auth routes (and their preflights) get the headers too.
  app.enableCors({ origin: config.CORS_ORIGINS, credentials: true });

  // Better Auth reads the raw body, so it runs before Nest's JSON body parser.
  const authHandler = toNodeHandler(app.get<Auth>(AUTH));
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.originalUrl.startsWith('/api/auth/')) {
      void authHandler(req, res);
      return;
    }
    next();
  });

  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useWebSocketAdapter(new ConfiguredIoAdapter(app, config.CORS_ORIGINS));
  app.enableShutdownHooks();

  if (config.NODE_ENV !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Nanak Flow API')
        .setDescription('Hospital patient records and access management')
        .setVersion('1.0')
        .addCookieAuth('better-auth.session_token')
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }

  return config;
}
