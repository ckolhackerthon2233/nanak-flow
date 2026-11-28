import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { EmailService } from './email.service.js';
import { EMAIL_PROVIDER, type EmailProvider } from './providers/email-provider.js';
import { LogEmailProvider } from './providers/log.provider.js';
import { ResendEmailProvider } from './providers/resend.provider.js';

@Global()
@Module({
  providers: [
    {
      provide: EMAIL_PROVIDER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): EmailProvider =>
        config.EMAIL_DELIVERY_MODE === 'resend' && config.RESEND_API_KEY
          ? new ResendEmailProvider(config.RESEND_API_KEY)
          : new LogEmailProvider(),
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
