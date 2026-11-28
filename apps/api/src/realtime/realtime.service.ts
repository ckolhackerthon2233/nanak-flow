import { Injectable } from '@nestjs/common';
import type { RealtimeEvent } from './realtime.events.js';
import { RealtimeGateway } from './realtime.gateway.js';

/** Feature modules emit through this service instead of touching the socket server. */
@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  emitToRoom(room: string, event: RealtimeEvent, payload: Record<string, unknown>) {
    this.gateway.server.to(room).emit(event, payload);
  }
}
