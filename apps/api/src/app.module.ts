import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from './config/config.module.js';
import { HealthModule } from './health/health.module.js';
import { AccessModule } from './modules/access/access.module.js';
import { AppointmentsModule } from './modules/appointments/appointments.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { EncountersModule } from './modules/encounters/encounters.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PatientsModule } from './modules/patients/patients.module.js';
import { QrModule } from './modules/qr/qr.module.js';
import { EmailModule } from './notifications/email/email.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AuthModule,
    EmailModule,
    RealtimeModule,
    AuditModule,
    AccessModule,
    NotificationsModule,
    HealthModule,
    PatientsModule,
    QrModule,
    AppointmentsModule,
    EncountersModule,
  ],
})
export class AppModule {}
