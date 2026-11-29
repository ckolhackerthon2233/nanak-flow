import { Logger } from '@nestjs/common';
import {
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { SessionService } from '../auth/session.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { rooms } from './realtime.events.js';

/**
 * Socket.IO entry point at /realtime. CORS is configured on the adapter in main.ts.
 *
 * The handshake is authenticated from the Better Auth session cookie. The socket
 * joins its own user room, and staff also join their hospital, role, department
 * and ward rooms. Rooms come from the database, never from the client.
 */
@WebSocketGateway({ namespace: '/realtime' })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const user = await this.sessions.resolve(client.handshake.headers);
      if (!user) {
        client.disconnect(true);
        return;
      }
      const joined = [rooms.user(user.id)];
      if (user.hospitalId && user.role !== 'PATIENT') {
        joined.push(rooms.hospital(user.hospitalId), rooms.role(user.hospitalId, user.role));
        const membership = await this.prisma.staffMembership.findFirst({
          where: { userId: user.id, hospitalId: user.hospitalId, isActive: true },
          select: { departmentId: true, wardIds: true },
        });
        if (membership?.departmentId) {
          joined.push(rooms.department(user.hospitalId, membership.departmentId));
        }
        for (const wardId of membership?.wardIds ?? []) {
          joined.push(rooms.ward(user.hospitalId, wardId));
        }
      }
      await client.join(joined);
      this.logger.debug(`Socket ${client.id} joined ${joined.length} rooms`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Socket disconnected: ${client.id}`);
  }
}
