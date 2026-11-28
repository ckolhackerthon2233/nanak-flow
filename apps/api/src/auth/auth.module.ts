import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AUTH, createAuth } from './auth.factory.js';
import { AuthGuard } from './auth.guard.js';
import { MeController } from './me.controller.js';
import { PermissionsGuard } from './permissions.guard.js';
import { SessionService } from './session.service.js';

@Global()
@Module({
  controllers: [MeController],
  providers: [
    {
      provide: AUTH,
      inject: [PrismaService, APP_CONFIG],
      useFactory: (prisma: PrismaService, config: AppConfig) => createAuth(prisma, config),
    },
    SessionService,
    // Order matters: AuthGuard attaches request.user, then PermissionsGuard reads it.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
  exports: [AUTH, SessionService],
})
export class AuthModule {}
