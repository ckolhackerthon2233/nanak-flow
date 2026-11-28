import type { Env } from './env.schema.js';

/** Injection token for the validated environment. Inject it instead of reading process.env. */
export const APP_CONFIG = Symbol('APP_CONFIG');
export type AppConfig = Readonly<Env>;
