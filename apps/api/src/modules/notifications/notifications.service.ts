import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RealtimeEvent, rooms } from '../../realtime/realtime.events.js';
import { RealtimeService } from '../../realtime/realtime.service.js';

export interface NotifyInput {
  hospitalId: string;
  userId: string;
  type: string;
  /** Generic wording only, e.g. "A lab result is ready". Never PHI. */
  title: string;
  body: string;
  /** Portal path the user opens to see details after an auth check. */
  link?: string;
}

/** In-app notifications. The realtime payload carries only the notification id. */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async notify(input: NotifyInput, tx?: Prisma.TransactionClient) {
    const client = tx ?? this.prisma;
    const row = await client.notification.create({ data: input, select: { id: true } });
    this.realtime.emitToRoom(rooms.user(input.userId), RealtimeEvent.NotificationCreated, {
      notificationId: row.id,
      type: input.type,
    });
    return row;
  }

  async notifyMany(inputs: NotifyInput[]) {
    for (const input of inputs) await this.notify(input);
  }

  list(userId: string, limit = 30) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
    });
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
