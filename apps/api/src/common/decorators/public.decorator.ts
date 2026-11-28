import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a route as reachable without a session. The global AuthGuard (backend prompt 02) reads it. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
