import { Injectable, Logger } from '@nestjs/common';
import type { RealtimeEvent } from './realtime.events.js';
import { RealtimeGateway } from './realtime.gateway.js';

/** Feature modules emit through this service instead of touching the socket server. */
@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);

  constructor(private readonly gateway: RealtimeGateway) {}

  /** Payloads must hold ids and status only. Emitting never fails the caller. */
  emitToRoom(room: string | string[], event: RealtimeEvent, payload: Record<string, unknown>) {
    try {
      this.gateway.server?.to(room).emit(event, payload);
    } catch (error) {
      this.logger.warn(`Realtime emit failed for ${event}: ${(error as Error).message}`);
    }
  }
}
