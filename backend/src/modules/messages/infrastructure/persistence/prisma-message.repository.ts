import { Injectable } from '@nestjs/common';
import {
  ESCALATION_URGENCIES,
  SYNC_TARGETS,
  type Category,
  type SyncStatus,
  type SyncTarget,
} from '@triage/contracts';
import { Prisma } from '../../../../generated/prisma/client.js';
import { categoryFromDb, categoryToDb } from '../../../../shared/database/enum-mapping.js';
import { PrismaService } from '../../../../shared/database/prisma.service.js';
import { DuplicateMessageError } from '../../domain/errors.js';
import type { IntegrationSync, Message, NewMessage, Triage } from '../../domain/message.js';
import type { SyncJob } from '../../domain/ports/job-queues.port.js';
import type {
  CompletedTriage,
  MessageListFilter,
  MessagePage,
  MessageRepository,
  SyncUpdate,
} from '../../domain/ports/message-repository.port.js';

const WITH_RELATIONS = { triage: true, syncs: true } satisfies Prisma.MessageInclude;

type MessageRow = Prisma.MessageGetPayload<{ include: typeof WITH_RELATIONS }>;

/** Unique constraint violation. */
const UNIQUE_VIOLATION = 'P2002';

@Injectable()
export class PrismaMessageRepository implements MessageRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createWithPendingTriage(input: NewMessage): Promise<Message> {
    try {
      // A nested create runs in one transaction: message, triage and syncs, or nothing.
      const row = await this.prisma.message.create({
        data: {
          externalMessageId: input.externalMessageId,
          senderPhone: input.senderPhone,
          customerName: input.customerName,
          messageText: input.messageText,
          sentAt: input.sentAt,
          rawPayload: input.rawPayload as Prisma.InputJsonValue,
          triage: { create: {} },
          syncs: { create: SYNC_TARGETS.map((target) => ({ target })) },
        },
        include: WITH_RELATIONS,
      });
      return toMessage(row);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_VIOLATION
      ) {
        throw new DuplicateMessageError(input.externalMessageId);
      }
      throw error;
    }
  }

  async findById(id: string): Promise<Message | null> {
    const row = await this.prisma.message.findUnique({ where: { id }, include: WITH_RELATIONS });
    return row ? toMessage(row) : null;
  }

  async findByExternalId(externalMessageId: string): Promise<Message | null> {
    const row = await this.prisma.message.findUnique({
      where: { externalMessageId },
      include: WITH_RELATIONS,
    });
    return row ? toMessage(row) : null;
  }

  async list({ page, pageSize, urgency, category }: MessageListFilter): Promise<MessagePage> {
    const where: Prisma.MessageWhereInput =
      urgency || category
        ? {
            triage: {
              is: {
                status: { not: 'pending' },
                ...(urgency && { urgency }),
                ...(category && { category: categoryToDb(category) }),
              },
            },
          }
        : {};

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.message.findMany({
        where,
        include: WITH_RELATIONS,
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.message.count({ where }),
    ]);
    return { items: rows.map(toMessage), total };
  }

  async findIdsWithPendingTriage(limit: number): Promise<string[]> {
    const rows = await this.prisma.triageResult.findMany({
      where: { status: 'pending' },
      select: { messageId: true },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    return rows.map((row) => row.messageId);
  }

  async findPendingSyncsOfEscalatedMessages(limit: number): Promise<SyncJob[]> {
    const rows = await this.prisma.integrationSync.findMany({
      where: {
        status: 'pending',
        message: {
          triage: { is: { status: 'completed', urgency: { in: [...ESCALATION_URGENCIES] } } },
        },
      },
      select: { messageId: true, target: true },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    return rows.map(({ messageId, target }) => ({ messageId, target }));
  }

  async completeTriage(messageId: string, triage: CompletedTriage): Promise<boolean> {
    const { count } = await this.prisma.triageResult.updateMany({
      where: { messageId, status: 'pending' },
      data: {
        status: 'completed',
        category: categoryToDb(triage.category),
        sentiment: triage.sentiment,
        urgency: triage.urgency,
        summary: triage.summary,
        source: triage.source,
        model: triage.model,
        rawOutput: triage.rawOutput,
        error: triage.error,
      },
    });
    return count === 1;
  }

  async failTriage(messageId: string, error: string): Promise<void> {
    await this.prisma.triageResult.updateMany({
      where: { messageId, status: 'pending' },
      data: { status: 'failed', error },
    });
  }

  async overrideCategory(messageId: string, category: Category, at: Date): Promise<boolean> {
    const { count } = await this.prisma.triageResult.updateMany({
      where: { messageId, status: { not: 'pending' } },
      data: { category: categoryToDb(category), source: 'manual', overriddenAt: at },
    });
    return count === 1;
  }

  async updateSync(messageId: string, target: SyncTarget, update: SyncUpdate): Promise<void> {
    await this.prisma.integrationSync.update({
      where: { messageId_target: { messageId, target } },
      data: update,
    });
  }

  async transitionSync(
    messageId: string,
    target: SyncTarget,
    expected: SyncStatus,
    update: SyncUpdate,
  ): Promise<boolean> {
    const { count } = await this.prisma.integrationSync.updateMany({
      where: { messageId, target, status: expected },
      data: update,
    });
    return count === 1;
  }
}

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    externalMessageId: row.externalMessageId,
    senderPhone: row.senderPhone,
    customerName: row.customerName,
    messageText: row.messageText,
    sentAt: row.sentAt,
    receivedAt: row.receivedAt,
    triage: toTriage(row.triage),
    syncs: [...row.syncs]
      .sort((a, b) => SYNC_TARGETS.indexOf(a.target) - SYNC_TARGETS.indexOf(b.target))
      .map(toSync),
  };
}

function toTriage(row: MessageRow['triage']): Triage {
  if (!row) {
    // Cannot happen for rows created by `createWithPendingTriage`; treat as not triaged yet.
    return {
      status: 'pending',
      category: null,
      sentiment: null,
      urgency: null,
      summary: null,
      source: null,
      model: null,
      rawOutput: null,
      error: null,
      overriddenAt: null,
    };
  }
  return {
    status: row.status,
    category: row.category ? categoryFromDb(row.category) : null,
    sentiment: row.sentiment,
    urgency: row.urgency,
    summary: row.summary,
    source: row.source,
    model: row.model,
    rawOutput: row.rawOutput,
    error: row.error,
    overriddenAt: row.overriddenAt,
  };
}

function toSync(row: MessageRow['syncs'][number]): IntegrationSync {
  return {
    target: row.target,
    status: row.status,
    attempts: row.attempts,
    lastError: row.lastError,
    externalRef: row.externalRef,
    updatedAt: row.updatedAt,
  };
}
