import { z } from 'zod';
import { SYNC_STATUSES, SYNC_TARGETS, TRIAGE_SOURCES, TRIAGE_STATUSES } from './enums.js';
import { categorySchema, sentimentSchema, urgencySchema } from './triage.js';

export const syncTargetSchema = z.enum(SYNC_TARGETS);
export const syncStatusSchema = z.enum(SYNC_STATUSES);
export const triageSourceSchema = z.enum(TRIAGE_SOURCES);
export const triageStatusSchema = z.enum(TRIAGE_STATUSES);

/** Delivery state of one third-party integration for one message. */
export const syncStateSchema = z.object({
  target: syncTargetSchema,
  status: syncStatusSchema,
  attempts: z.int().nonnegative(),
  lastError: z.string().nullable(),
  /** Id returned by the third party (Notion page id, WhatsApp message id). */
  externalRef: z.string().nullable(),
  updatedAt: z.iso.datetime(),
});
export type SyncState = z.infer<typeof syncStateSchema>;

/**
 * Triage values for a message. Category, sentiment, urgency, summary and source
 * are null while `status` is `pending`.
 */
export const triageViewSchema = z.object({
  status: triageStatusSchema,
  category: categorySchema.nullable(),
  sentiment: sentimentSchema.nullable(),
  urgency: urgencySchema.nullable(),
  summary: z.string().nullable(),
  source: triageSourceSchema.nullable(),
  /** Set when an operator changed the category manually. */
  overriddenAt: z.iso.datetime().nullable(),
});
export type TriageView = z.infer<typeof triageViewSchema>;

/** One message as returned by the list and detail endpoints. */
export const messageViewSchema = z.object({
  id: z.uuid(),
  messageId: z.string(),
  senderPhone: z.string(),
  customerName: z.string(),
  messageText: z.string(),
  /** `timestamp` from the webhook payload. */
  sentAt: z.iso.datetime(),
  /** When the backend stored the message. */
  receivedAt: z.iso.datetime(),
  triage: triageViewSchema,
  /** Always one entry per target in `SYNC_TARGETS`, in that order. */
  syncs: z.array(syncStateSchema),
});
export type MessageView = z.infer<typeof messageViewSchema>;

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** Query string of `GET /api/messages`. Values arrive as strings and are coerced. */
export const listMessagesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  urgency: urgencySchema.optional(),
  category: categorySchema.optional(),
});
export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;

export const paginationMetaSchema = z.object({
  page: z.int().min(1),
  pageSize: z.int().min(1),
  total: z.int().nonnegative(),
  totalPages: z.int().nonnegative(),
});
export type PaginationMeta = z.infer<typeof paginationMetaSchema>;

export const messageListResponseSchema = z.object({
  data: z.array(messageViewSchema),
  meta: paginationMetaSchema,
});
export type MessageListResponse = z.infer<typeof messageListResponseSchema>;

/** Body of `PATCH /api/messages/:id/triage`. */
export const overrideCategoryRequestSchema = z.object({
  category: categorySchema,
});
export type OverrideCategoryRequest = z.infer<typeof overrideCategoryRequestSchema>;
