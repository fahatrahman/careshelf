import { Injectable } from '@nestjs/common';
import { PrismaService, Tx } from '../database/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}
  record(actorId: string | null, action: string, targetType: string, targetId: string, details?: object, tx?: Tx) {
    const db = tx ?? this.prisma;
    return db.auditLog.create({ data: { actorId, action, targetType, targetId, details: (details ?? undefined) as any } });
  }
}
