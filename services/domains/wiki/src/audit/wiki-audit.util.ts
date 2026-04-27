import { PrismaService } from '../prisma.service';

export type WikiAuditActorType = 'USER' | 'SYSTEM' | 'AUTOMATICS' | 'COLLABORATOR';

export async function writeWikiAudit(prisma: PrismaService, input: {
  action: string;
  entity: string;
  entityId?: string | null;
  actorId?: string | null;
  actorType: WikiAuditActorType;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const normalizedActorId =
    input.actorType === 'SYSTEM' || input.actorType === 'AUTOMATICS'
      ? null
      : String(input.actorId || '').trim() || null;

  await prisma.auditLog.create({
    data: {
      actorId: normalizedActorId,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId || null,
      metadata: {
        domain: 'wiki',
        actorType: input.actorType,
        ...(input.metadata || {}),
      },
    },
  });
}
