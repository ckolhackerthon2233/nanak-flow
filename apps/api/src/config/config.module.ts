import { Global, Module } from '@nestjs/common';
import { APP_CONFIG } from './app-config.js';
import { validateEnv } from './env.schema.js';

/** Validates the environment once at boot. The app fails fast if it is invalid. */
@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => Object.freeze(validateEnv(process.env)) }],
  exports: [APP_CONFIG],
})
export class ConfigModule {}
