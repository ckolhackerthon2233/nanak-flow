import { Injectable, Logger } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface AuditEntry {
  actor: Pick<AuthenticatedUser, 'id' | 'hospitalId'> | null;
  /** Overrides the actor's hospital, e.g. for public activation where there is no session. */
  hospitalId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  patientId?: string | null;
  /** Ids, counts and outcomes only. Never names, diagnoses or other PHI. */
  metadata?: Prisma.InputJsonValue;
}

type AuditWriter = Pick<Prisma.TransactionClient, 'auditLog'>;

/**
 * Append-only audit trail. Every PHI read and write goes through `record`.
 * Pass the transaction client when the audit row must commit with the change.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, tx?: AuditWriter): Promise<void> {
    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        actorId: entry.actor?.id ?? null,
        hospitalId: entry.hospitalId ?? entry.actor?.hospitalId ?? null,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId ?? null,
        patientId: entry.patientId ?? null,
        metadata: entry.metadata,
      },
    });
  }

  /** For failure paths: never let an audit write failure mask the original error. */
  async recordSafely(entry: AuditEntry): Promise<void> {
    try {
      await this.record(entry);
    } catch {
      this.logger.error(`Failed to write audit entry for action ${entry.action}`);
    }
  }
}
